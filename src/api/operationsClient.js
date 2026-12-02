// Cliente de Operaciones de compra, pagos, resúmenes y cartera de proveedores. Habla con la API real (`/operations`, `/reports/*-summary`).
// Solo si el servidor no tuviera el recurso (404) usa el servidor simulado de operationsDemo.js y lo avisa con `demo: true`.
// El servidor devuelve ids (`supplier_id`, `importer_id`); aquí se les pone el nombre para que las pantallas no tengan que buscarlo.
import { reabRequest } from "./reabApiClient";
import { base44 } from "./base44Client";
import { getLookups, resetLookups } from "./commercialClient";
import * as demo from "./operationsDemo";
import { demoAggregates } from "./containersClient";

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);
const clean = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "all"));

// ¿Existe /operations en el servidor? Se averigua una vez por sesión de la página.
let opsMode = null;
const isEx = (id) => String(id).startsWith("demo-");   // operaciones de ejemplo: viven solo en este navegador
const exampleMode = () => opsMode === "server";           // el servidor existe: son ejemplos porque aún no hay datos, no porque falte el módulo

async function operationsDemoMode() {
  if (opsMode) return opsMode === "demo";
  try { await reabRequest("GET", "/operations", { params: { pageSize: 1, count: "none" } }); opsMode = "server"; }
  catch (e) { opsMode = e?.status === 404 ? "demo" : "server"; }
  return opsMode === "demo";
}

// Campos que el servidor admite al crear/editar una operación (rechaza con 422 los desconocidos)
const WRITABLE = new Set([
  "legacy_code", "flow_type", "company", "supplier_id", "purchase_order_id", "merchandise", "origin_country", "comercial", "status", "cargo_type",
  "ets", "eta", "received_date", "invoiced_tkc_date", "invoiced_versat_date", "inventory_received_date", "legal_submitted_date", "legal_signed_date",
  "importer_id", "forwarder", "destination_warehouse", "docs_delivered_economia", "payment_terms", "total_amount", "currency",
  "importer_payment", "notes",
]);
const onlyWritable = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([k, v]) => WRITABLE.has(k) && v !== undefined));

function normOp(o, lk) {
  if (!o) return o;
  return {
    ...o,
    supplier_name: o.supplier_name ?? lk.suppliers.get(o.supplier_id)?.name ?? null,
    importer: o.importer ?? lk.importers.get(o.importer_id)?.name ?? "",
    payments: (o.payments ?? []).map((p, i) => ({ ...p, n: p.n ?? p.number ?? i + 1 })),
  };
}
const normHistory = (h) => ({
  who: h.who ?? h.changed_by ?? h.user ?? h.created_by ?? "",
  when: h.when ?? h.changed_at ?? h.created_at ?? h.at,
  field: h.field ?? h.column ?? "",
  from: h.from ?? h.old_value ?? h.old ?? null,
  to: h.to ?? h.new_value ?? h.new ?? null,
});

/** Filtros: flow_type, status, comercial, company, supplier_id, port_alert, overdue ("true"), search (→ q). */
export async function listOperations(filters = {}) {
  if (await operationsDemoMode()) { const r = await demo.demoList(clean(filters)); return { rows: r.rows, total: r.total, demo: true }; }
  const { search, ...rest } = clean(filters);
  const [res, lk] = await Promise.all([
    reabRequest("GET", "/operations", { params: { pageSize: 5000, count: "none", sortBy: "eta", sortOrder: "desc", ...rest, ...(search ? { q: search } : {}) } }),
    getLookups(),
  ]);
  let rows = (unwrap(res) ?? []).map(o => normOp(o, lk));
  // Si el servidor aún no manda los agregados de contenedores (§4.3), se completan con los guardados en este navegador
  if (rows.length && rows.every(o => o.containers_count == null)) {
    const agg = demoAggregates(rows.filter(o => o.flow_type === "importacion"));
    rows = rows.map(o => { const a = agg.get(o.id); return a ? { ...o, containers_count: a.containers_count, containers_received: a.containers_received, containers_progress: a.containers_progress, port_alert: a.port_alert ?? o.port_alert, days_since_arrival: a.days_since_arrival ?? o.days_since_arrival } : o; });
  }
  // El servidor ya existe: si no devuelve operaciones se muestra la lista vacía (antes se rellenaba con ejemplos)
  // Operaciones nacidas de Ofertas del servidor simulado (mientras no exista /supplier-quotes): viven en este navegador
  const local = (await demo.demoListFromQuotes()).map(o => ({ ...o, local: true }));
  return { rows: [...local, ...rows], total: (res?.pagination?.totalItems ?? rows.length) + local.length, demo: false, local: local.length > 0 };
}

export async function getOperation(id) {
  if (await operationsDemoMode() || isEx(id)) return { data: await demo.demoGet(id), demo: true, example: exampleMode() };
  const [res, lk] = await Promise.all([reabRequest("GET", `/operations/${id}`), getLookups()]);
  return { data: normOp(unwrap(res), lk), demo: false };
}

export async function createOperation(body) {
  if (await operationsDemoMode()) return { data: await demo.demoCreate(body), demo: true };
  const clean0 = Object.fromEntries(Object.entries(onlyWritable(body)).filter(([, v]) => v !== "" && v !== null));
  return { data: unwrap(await reabRequest("POST", "/operations", { body: clean0 })), demo: false };
}

/** Cambia campos (estado, fechas, logística, documentos…). El servidor valida las transiciones de estado. */
export async function updateOperation(id, patch) {
  if (await operationsDemoMode() || isEx(id)) return { data: await demo.demoPatch(id, patch), demo: true, example: exampleMode() };
  return { data: unwrap(await reabRequest("PATCH", `/operations/${id}`, { body: onlyWritable(patch) })), demo: false };
}

/**
 * Cambio de estado (contrato §4.1): POST /operations/{id}/transition { to, reason }. Si el servidor aún no tiene ese
 * endpoint (404/405) se usa el PATCH de siempre. `isAdmin` y `who` solo los usa el servidor simulado.
 */
export async function transitionOperation(id, to, { reason, isAdmin, who } = {}) {
  if (await operationsDemoMode() || isEx(id)) return { data: await demo.demoTransition(id, to, { reason, isAdmin, who }), demo: true, example: exampleMode() };
  try {
    return { data: unwrap(await reabRequest("POST", `/operations/${id}/transition`, { body: clean({ to, reason }) })), demo: false };
  } catch (e) {
    if (e?.status !== 404 && e?.status !== 405) throw e;
    return { data: unwrap(await reabRequest("PATCH", `/operations/${id}`, { body: { status: to } })), demo: false };
  }
}

/** Registra una cuota: { date, amount, currency? }. Máximo 3 por operación y la suma no puede pasar del total (lo valida el servidor). */
export async function addPayment(id, payment) {
  if (await operationsDemoMode() || isEx(id)) return { data: await demo.demoAddPayment(id, payment), demo: true, example: exampleMode() };
  const body = clean({ date: payment.date, amount: Number(payment.amount), currency: payment.currency });
  return { data: unwrap(await reabRequest("POST", `/operations/${id}/payments`, { body })), demo: false };
}
export async function updatePayment(id, n, patch) {
  return { data: unwrap(await reabRequest("PATCH", `/operations/${id}/payments/${n}`, { body: clean(patch) })), demo: false };
}
export async function deletePayment(id, n) { await reabRequest("DELETE", `/operations/${id}/payments/${n}`); }

/** Historial de cambios: [{ who, when, field, from, to }]. */
export async function getOperationHistory(id) {
  if (await operationsDemoMode() || isEx(id)) return { data: await demo.demoHistory(id), demo: true, example: exampleMode() };
  const res = await reabRequest("GET", `/operations/${id}/history`, { params: { pageSize: 200 } });
  return { data: (unwrap(res) ?? []).map(normHistory), demo: false };
}

// ── Resúmenes (equivalen a sus tablas dinámicas). Respuesta: { rows: [...], totals: {...} } ──
async function summary(path, params, demoFn, mapRow = (r) => r) {
  try {
    const res = await reabRequest("GET", path, { params: clean(params) });
    const body = res?.data && !Array.isArray(res.data) ? res.data : res;
    return { rows: (body?.rows ?? (Array.isArray(res?.data) ? res.data : [])).map(mapRow), totals: body?.totals ?? {}, demo: false };
  } catch (e) {
    if (e?.status !== 404) throw e;
    const r = await demoFn();
    return { rows: r.rows, totals: r.totals, demo: true };
  }
}
/** group_by: status | comercial | origin | supplier | importer | month */
export const getOperationsSummary = (groupBy = "status") =>
  summary("/reports/operations-summary", { group_by: groupBy === "comercial" ? "status" : groupBy }, () => demo.demoOperationsSummary(groupBy));

// El servidor no documenta cómo llama a la columna del grupo: se busca entre los nombres posibles.
const LABEL_KEYS = ["label", "group", "group_label", "key", "name", "value", "comercial", "category", "type", "commercialization", "origin", "supplier", "importer", "month", "status"];
const suppliersRow = (r) => {
  const k = LABEL_KEYS.find(x => typeof r[x] === "string" && r[x] !== "") ?? LABEL_KEYS.find(x => r[x] != null);
  const label = k ? String(r[k]) : "—";
  return { ...r, key: r.key ?? label, label, suppliers: r.suppliers ?? 0, active: r.active ?? r.active_suppliers ?? null, operations: r.operations ?? null };
};
/** group_by: comercial | category | type | commercialization */
export const getSuppliersSummary = (groupBy = "comercial") =>
  summary("/reports/suppliers-summary", { group_by: groupBy }, async () =>
    demo.demoSuppliersSummary(groupBy, await base44.entities.Supplier.list("name", 1000)), suppliersRow)
    .then(r => ({ ...r, totals: { ...r.totals, active: r.totals?.active ?? r.totals?.active_suppliers } }));

export { resetLookups };
