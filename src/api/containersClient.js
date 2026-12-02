// Contenedores de una operación (/operations/{id}/containers, /operation-containers/{id}) y días libres por naviera
// (/shipping-line-terms). Contrato §5. Si el servidor aún no tiene esos recursos (404) se guardan en este navegador
// (servidor simulado) y se avisa con `demo: true`. Los cálculos (plazos, semáforo, etapa) son del servidor; el simulado
// los hace con utils/containerFlow.js.
import { reabRequest } from "./reabApiClient";
import { DEFAULT_TERMS, enrichContainer, aggregateContainers } from "@/utils/containerFlow";

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);
const LS = "reab_demo_containers_v1";
const LS_TERMS = "reab_demo_shipping_terms_v1";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const uid = () => `cont-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const sim = (v) => new Promise(r => setTimeout(() => r(v), 80));

export const CONTAINER_FIELDS = ["container_number", "bl_number", "shipping_line", "cargo_type", "etd", "eta", "actual_arrival_date",
  "health_release", "veterinary_release", "phytosanitary_release", "onure_release", "release_date", "red_channel",
  "extraction_date", "return_date", "destination_warehouse", "received_date", "notes"];
const pick = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([k, v]) => CONTAINER_FIELDS.includes(k) && v !== undefined));

let mode = null;   // "server" | "demo"
async function isDemo(opId) {
  if (String(opId).startsWith("demo-")) return true;   // operación de ejemplo: sus contenedores también lo son
  if (mode) return mode === "demo";
  try { await reabRequest("GET", `/operations/${opId}/containers`, { params: { pageSize: 1, count: "none" } }); mode = "server"; }
  catch (e) { mode = e?.status === 404 ? "demo" : "server"; }
  return mode === "demo";
}
export const containersAreDemo = () => mode === "demo";

// ── Días libres por naviera ─────────────────────────────────────────────────────────────────────
let termsMode = null;
export async function listShippingTerms() {
  if (termsMode !== "demo") {
    try {
      const rows = unwrap(await reabRequest("GET", "/shipping-line-terms", { params: { pageSize: 500, count: "none" } })) ?? [];
      termsMode = "server";
      return { rows: rows.length ? rows : DEFAULT_TERMS, demo: false };
    } catch (e) { if (e?.status !== 404) throw e; termsMode = "demo"; }
  }
  return { rows: read(LS_TERMS, DEFAULT_TERMS), demo: true };
}
/** Guarda la tabla completa (simulado) o fila a fila (servidor). */
export async function saveShippingTerms(rows) {
  const clean = rows.map(r => ({ shipping_line: String(r.shipping_line ?? "").trim(), cargo_type: r.cargo_type, extract_days: Number(r.extract_days), return_days: Number(r.return_days), ...(r.id ? { id: r.id } : {}) }));
  if (termsMode !== "server") { write(LS_TERMS, clean); return { demo: true }; }
  const current = unwrap(await reabRequest("GET", "/shipping-line-terms", { params: { pageSize: 500, count: "none" } })) ?? [];
  for (const c of current) if (!clean.some(r => r.id === c.id)) await reabRequest("DELETE", `/shipping-line-terms/${c.id}`);
  for (const r of clean) {
    const { id, ...body } = r;
    if (id) await reabRequest("PATCH", `/shipping-line-terms/${id}`, { body }); else await reabRequest("POST", "/shipping-line-terms", { body });
  }
  return { demo: false };
}

// ── Contenedores ────────────────────────────────────────────────────────────────────────────────
function demoRows(opId, op) {
  const all = read(LS, {});
  if (all[opId]) return all[opId];
  // Migración (§9): una operación con BL o contenedor propios se convierte en un contenedor
  if (op && (op.container_number || op.bl_number) && op.flow_type === "importacion") {
    const arrived = ["Def Importadora", "Contratación Importadora", "Pago Importadora", "Liberación Importadora", "Canal Rojo", "Extracción", "Recibido almacén"].includes(op.status);
    return [{
      id: `${opId}-c1`, operation_id: opId, container_number: op.container_number || "Sin número", bl_number: op.bl_number || null,
      shipping_line: op.forwarder || null, cargo_type: op.cargo_type || "seco", etd: op.ets || null, eta: op.eta || null,
      actual_arrival_date: arrived ? op.eta || null : null,
      health_release: op.health_release || "pendiente", veterinary_release: op.veterinary_release || "pendiente",
      phytosanitary_release: op.phytosanitary_release || "pendiente", onure_release: op.onure_release || "pendiente",
      release_date: ["Liberación Importadora", "Canal Rojo", "Extracción", "Recibido almacén"].includes(op.status) ? op.eta || null : null,
      red_channel: op.status === "Canal Rojo", extraction_date: ["Extracción", "Recibido almacén"].includes(op.status) ? op.eta || null : null,
      return_date: op.container_return_date || null, destination_warehouse: op.destination_warehouse || null,
      received_date: op.received_date || null, notes: null, migrated: true,
    }];
  }
  return [];
}
const saveDemo = (opId, rows) => { const all = read(LS, {}); all[opId] = rows; write(LS, all); };

/** Contenedores de la operación, ya con sus cálculos, y el agregado para la operación. */
export async function listContainers(opId, op) {
  const { rows: terms } = await listShippingTerms().catch(() => ({ rows: DEFAULT_TERMS }));
  let rows, demo;
  if (await isDemo(opId)) { rows = demoRows(opId, op); demo = true; }
  else { rows = unwrap(await reabRequest("GET", `/operations/${opId}/containers`, { params: { pageSize: 200, count: "none" } })) ?? []; demo = false; }
  // El servidor ya los manda calculados; si falta algún campo se completa aquí
  const enriched = rows.map(c => (c.stage && "port_alert" in c ? c : enrichContainer(c, terms)));
  return { rows: enriched, aggregate: aggregateContainers(enriched), demo };
}

/** Agregados de varias operaciones a la vez (solo simulado; el servidor los manda en cada operación). */
export function demoAggregates(ops) {
  const all = read(LS, {});
  const terms = read(LS_TERMS, DEFAULT_TERMS);
  const out = new Map();
  for (const op of ops) {
    const rows = all[op.id] ?? demoRows(op.id, op);
    if (rows.length) out.set(op.id, aggregateContainers(rows.map(c => enrichContainer(c, terms))));
  }
  return out;
}

export async function createContainer(opId, body, op) {
  if (await isDemo(opId)) {
    const rows = demoRows(opId, op);
    if (!String(body.container_number ?? "").trim()) { const e = new Error("Falta el número de contenedor."); e.status = 422; throw e; }
    const c = { id: uid(), operation_id: opId, cargo_type: "seco", health_release: "pendiente", veterinary_release: "pendiente",
      phytosanitary_release: "pendiente", onure_release: "pendiente", red_channel: false, ...pick(body) };
    saveDemo(opId, [...rows, c]);
    return sim(c);
  }
  return unwrap(await reabRequest("POST", `/operations/${opId}/containers`, { body: pick(body) }));
}

export async function updateContainer(opId, id, patch, op) {
  if (await isDemo(opId)) {
    const rows = demoRows(opId, op).map(c => (c.id === id ? { ...c, ...pick(patch) } : c));
    saveDemo(opId, rows);
    return sim(rows.find(c => c.id === id));
  }
  return unwrap(await reabRequest("PATCH", `/operation-containers/${id}`, { body: pick(patch) }));
}

export async function deleteContainer(opId, id, op) {
  if (await isDemo(opId)) { saveDemo(opId, demoRows(opId, op).filter(c => c.id !== id)); return sim(true); }
  return reabRequest("DELETE", `/operation-containers/${id}`);
}
