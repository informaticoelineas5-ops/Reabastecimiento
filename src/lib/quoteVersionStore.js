// Oferta: productos nuevos, ampliación y versiones (reunión 10-dic-2026, tarea IS 35203761, subtareas 2 y 3).
// SERVIDOR SIMULADO, con el mismo modo de prueba que la revisión del pedido (lib/orderReviewStore.js): mientras el backend
// no tenga `requested_qty`, el estado «Esperando respuesta del proveedor» ni las versiones, se guardan en este navegador.
// La versión 2 sí es una Oferta real del servidor (se crea con las líneas de la v1 + los productos nuevos pedidos) y la v1
// se desestima con el motivo «Sustituida por la versión 2», así queda tal cual para consulta.

import { reviewDemoOn } from "@/lib/orderReviewStore";

const KEY = "reab_quote_versions_v1";
const EVT = "reab-order-review";   // mismo evento que la revisión del pedido: un solo «modo de prueba»

const ls = () => (typeof window !== "undefined" ? window.localStorage : null);
function loadAll() { try { return JSON.parse(ls()?.getItem(KEY) || "{}") || {}; } catch { return {}; } }
function saveAll(all) { ls()?.setItem(KEY, JSON.stringify(all)); try { window.dispatchEvent(new Event(EVT)); } catch { /* sin ventana */ } }
function patch(id, fn) { const all = loadAll(); all[id] = fn(all[id] ?? {}); saveAll(all); return all[id]; }

export const quoteVersionSnapshot = () => `${reviewDemoOn() ? 1 : 0}|${ls()?.getItem(KEY) ?? ""}`;

/** Datos extra de la oferta: { requested: {itemId: qty}, waiting, waitingSince, version, previous_id, previous_code, next_id, next_code } */
export function getQuoteExt(id) {
  if (!reviewDemoOn() || !id) return {};
  return loadAll()[id] ?? {};
}

/** «Cantidad que quiero» de un producto nuevo (null o 0 = no se compra). */
export function setRequestedQty(quoteId, itemId, qty) {
  patch(quoteId, r => ({ ...r, requested: { ...(r.requested ?? {}), [itemId]: qty == null || qty === "" ? null : Number(qty) } }));
}

/** Marca o quita «Esperando respuesta del proveedor» (ampliación pedida). */
export function setWaiting(quoteId, on, { user } = {}) {
  patch(quoteId, r => ({ ...r, waiting: !!on, waitingSince: on ? new Date().toISOString() : null, waitingBy: on ? (user?.full_name || user?.email || "") : null }));
}

/** Enlaza la versión anterior con la nueva. */
export function linkVersions(prev, next) {
  const pv = Number(getQuoteExt(prev.id).version ?? 1);
  patch(prev.id, r => ({ ...r, version: pv, waiting: false, next_id: next.id, next_code: next.code ?? "" }));
  patch(next.id, r => ({ ...r, version: pv + 1, previous_id: prev.id, previous_code: prev.code ?? "" }));
}
