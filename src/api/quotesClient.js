// Cliente de OFERTAS del proveedor (/supplier-quotes, contrato §3). Habla con la API real; si el servidor aún no tiene el
// recurso (404) usa el servidor simulado de quotesDemo.js y lo avisa con `demo: true`.
// Nota: `/offers` es otra cosa en la API (existencias por proveedor) y `/supplier-offers` es el Catálogo.
import { reabRequest } from "./reabApiClient";
import { base44 } from "./base44Client";
import * as demo from "./quotesDemo";
import { computeComparison } from "@/utils/quoteComparison";

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);
const clean = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "all"));

let mode = null;   // "server" | "demo"
async function isDemo() {
  if (mode) return mode === "demo";
  try { await reabRequest("GET", "/supplier-quotes", { params: { pageSize: 1, count: "none" } }); mode = "server"; }
  catch (e) { mode = e?.status === 404 ? "demo" : "server"; }
  return mode === "demo";
}
const isDemoId = (id) => String(id).startsWith("demoq");

// Campos de cabecera que se pueden escribir (§3.1); el resto los calcula el servidor
const WRITABLE = ["supplier_id", "purchase_order_id", "flow_type", "company", "comercial", "merchandise", "received_date", "valid_until",
  "currency", "payment_terms", "priority", "document_url", "analysis_url", "notes", "origin_country"];
const ITEM_FIELDS = ["purchase_order_item_id", "internal_product_code", "supplier_product_code", "product_name", "unit", "offered_qty", "unit_price", "currency", "is_new_product", "notes"];
const pick = (o, keys) => Object.fromEntries(Object.entries(o ?? {}).filter(([k, v]) => keys.includes(k) && v !== undefined));

/** Líneas de un pedido (para comparar y para copiar a la Oferta). */
export async function getOrderItems(orderId) {
  if (!orderId) return [];
  return base44.entities.PurchaseOrderItem.filter({ purchase_order_id: orderId }, "product_name", 500);
}

/** Filtros: status, status_in, supplier_id, purchase_order_id, comercial, flow_type, origin, q. */
export async function listQuotes(filters = {}) {
  if (await isDemo()) { const r = await demo.demoList(clean(filters)); return { rows: r.rows, total: r.total, demo: true }; }
  const res = await reabRequest("GET", "/supplier-quotes", { params: { pageSize: 500, count: "none", sortBy: "received_date", sortOrder: "desc", ...clean(filters) } });
  const rows = unwrap(res) ?? [];
  return { rows, total: res?.pagination?.totalItems ?? rows.length, demo: false };
}

export async function getQuote(id) {
  if (await isDemo() || isDemoId(id)) {
    const head = await demo.demoGet(id);
    const orderItems = head.purchase_order_id ? await getOrderItems(head.purchase_order_id).catch(() => []) : null;
    return { data: orderItems ? await demo.demoGet(id, { orderItems }) : head, demo: true };
  }
  const q = unwrap(await reabRequest("GET", `/supplier-quotes/${id}`));
  let items = q.items;
  if (!items) items = unwrap(await reabRequest("GET", "/supplier-quote-items", { params: { supplier_quote_id: id, pageSize: 1000, count: "none" } })) ?? [];
  // Si el servidor aún no devuelve la comparación, se calcula aquí como respaldo
  let comparison = q.comparison ?? null;
  if (!comparison && q.purchase_order_id) comparison = computeComparison(await getOrderItems(q.purchase_order_id).catch(() => []), items);
  return { data: { ...q, items, comparison }, demo: false };
}

export async function createQuote(body, user) {
  if (await isDemo()) return { data: await demo.demoCreate(body, user), demo: true };
  return { data: unwrap(await reabRequest("POST", "/supplier-quotes", { body: pick(body, WRITABLE) })), demo: false };
}

export async function updateQuote(id, patch) {
  if (await isDemo() || isDemoId(id)) return { data: await demo.demoUpdate(id, patch), demo: true };
  return { data: unwrap(await reabRequest("PATCH", `/supplier-quotes/${id}`, { body: pick(patch, WRITABLE) })), demo: false };
}

export async function deleteQuote(id) {
  if (await isDemo() || isDemoId(id)) return demo.demoDelete(id);
  return reabRequest("DELETE", `/supplier-quotes/${id}`);
}

/** Añade líneas a la Oferta (importación, entrada manual o copia del pedido). */
export async function addQuoteItems(id, lines, { replace = false } = {}) {
  if (await isDemo() || isDemoId(id)) return demo.demoSetItems(id, lines.map(l => pick(l, ITEM_FIELDS)), { replace });
  if (replace) {
    const old = unwrap(await reabRequest("GET", "/supplier-quote-items", { params: { supplier_quote_id: id, pageSize: 1000, count: "none" } })) ?? [];
    for (const it of old) await reabRequest("DELETE", `/supplier-quote-items/${it.id}`);
  }
  const items = lines.map(l => ({ ...pick(l, ITEM_FIELDS), supplier_quote_id: id }));
  for (let i = 0; i < items.length; i += 500) await reabRequest("POST", "/supplier-quote-items/bulk", { body: { items: items.slice(i, i + 500) } });
  return true;
}

export async function updateQuoteItem(quoteId, itemId, patch) {
  if (await isDemo() || isDemoId(quoteId)) return demo.demoUpdateItem(quoteId, itemId, pick(patch, ITEM_FIELDS));
  return reabRequest("PATCH", `/supplier-quote-items/${itemId}`, { body: pick(patch, ITEM_FIELDS) });
}

export async function deleteQuoteItem(quoteId, itemId) {
  if (await isDemo() || isDemoId(quoteId)) return demo.demoDeleteItem(quoteId, itemId);
  return reabRequest("DELETE", `/supplier-quote-items/${itemId}`);
}

const DEFAULT_REASON = {
  pendiente_propuesta_comercial: "Oferta del proveedor registrada",
  pendiente_ic: "Oferta del proveedor registrada; se envía a revisión de IC",
  pendiente_me: "Aprobada por IC; pasa a revisión de M/E",
  aprobado: "Aprobada por M/E",
  en_proceso: "Se retoma la oferta",
};

/**
 * Cambio de estado. Devuelve { data, operation } (operation solo al aprobar).
 * `role` y `user` solo los usa el servidor simulado; el real los saca del token.
 */
export async function transitionQuote(id, to, { reason, role, user, bridgeFromIC = false } = {}) {
  if (await isDemo() || isDemoId(id)) return { ...(await demo.demoTransition(id, to, { reason, role, user })), demo: true };
  // El servidor exige motivo en TODAS las transiciones (dic-2026). Las que el usuario no rellena llevan uno por defecto.
  if (!reason) reason = DEFAULT_REASON[to] ?? "Cambio de estado desde la web";
  const post = (t) => reabRequest("POST", `/supplier-quotes/${id}/transition`, { body: clean({ to: t, reason }) });
  let res;
  try { res = await post(to); }
  catch (err) {
    // Puente (reunión 10-dic, tarea IS 35203761 subtarea 2): una oferta de un pedido sin productos nuevos la aprueba IC
    // directamente. Mientras el servidor exija pasar por M/E, se hacen los dos pasos seguidos.
    if (bridgeFromIC && to === "aprobado" && err?.status === 409) {
      await post("pendiente_me");
      res = await post("aprobado");
      return { data: unwrap(res), operation: res?.operation ?? null, demo: false };
    }
    // Puente: el servidor aún exige pasar por «pendiente_propuesta_comercial» antes de IC (BACKEND_2 §estados).
    // Si rechaza el salto directo, se hacen los dos pasos seguidos y el comercial no ve el intermedio.
    if (to !== "pendiente_ic" || err?.status !== 409 || err?.code !== "INVALID_TRANSITION") throw err;
    await post("pendiente_propuesta_comercial");
    res = await post("pendiente_ic");
  }
  return { data: unwrap(res), operation: res?.operation ?? null, demo: false };
}

/** Historial de estados: [{ who, when, from, to, reason }], el más reciente primero. */
export async function getQuoteHistory(id) {
  if (await isDemo() || isDemoId(id)) return { data: await demo.demoHistory(id), demo: true };
  const rows = unwrap(await reabRequest("GET", `/supplier-quotes/${id}/history`, { params: { pageSize: 200 } })) ?? [];
  return { data: rows.map(h => ({ who: h.who ?? h.changed_by ?? "", when: h.when ?? h.changed_at ?? h.created_at, from: h.from ?? h.from_status ?? null, to: h.to ?? h.to_status, reason: h.reason ?? null })), demo: false };
}
