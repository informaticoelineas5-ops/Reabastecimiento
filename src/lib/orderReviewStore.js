// Revisión del PEDIDO por IC y M/E (reunión con comerciales del 10-dic-2026, tarea IS 35203761, subtarea 1).
//   Borrador → Revisión IC → Revisión M/E → Aprobado → Enviado al proveedor → Ofertado
// SERVIDOR SIMULADO: mientras el backend no tenga estos estados ni las cantidades por rol, la revisión se guarda SOLO en
// este navegador (localStorage) y solo está activa si se enciende el modo de prueba (lo hace un admin desde el pedido).
// Con el modo apagado la web se comporta como antes (Borrador → Enviado). Al aprobar M/E, la cantidad final se escribe en
// el servidor (final_qty de cada línea), así el PDF/Excel y lo que se envía al proveedor ya salen con la cantidad aprobada.
// Cuando el servidor publique la revisión, este archivo se sustituye por llamadas a la API.

const KEY = "reab_order_review_v1";
const FLAG = "reab_order_review_demo";
const EVT = "reab-order-review";

export const REVIEW_STATES = ["revision_ic", "revision_me", "aprobado"];

// Roles: comercial | analista (IC) | revisor (M/E) | admin (puede hacer todo, para probar el flujo con un solo usuario)
export const ORDER_REVIEW_TRANSITIONS = [
  { from: "borrador",    to: "revision_ic", role: "comercial", label: "Enviar a revisión de IC", kind: "advance" },
  { from: "revision_ic", to: "revision_me", role: "analista",  label: "Aprobar y pasar a M/E",   kind: "approve" },
  { from: "revision_ic", to: "borrador",    role: "analista",  label: "Rechazar",                kind: "reject", reason: true },
  { from: "revision_me", to: "aprobado",    role: "revisor",   label: "Aprobar pedido",          kind: "approve" },
  { from: "revision_me", to: "borrador",    role: "revisor",   label: "Rechazar",                kind: "reject", reason: true },
];

export function availableOrderTransitions(status, role) {
  return ORDER_REVIEW_TRANSITIONS.filter(t => t.from === status && (role === "admin" || t.role === role));
}

/** Rol que puede escribir su cantidad en cada paso. */
export const EDITING_ROLE = { borrador: "com", revision_ic: "ic", revision_me: "me" };

const ls = () => (typeof window !== "undefined" ? window.localStorage : null);
const emit = () => { try { window.dispatchEvent(new Event(EVT)); } catch { /* sin ventana */ } };

export const reviewDemoOn = () => ls()?.getItem(FLAG) === "1";
export function setReviewDemo(on) {
  if (on) ls()?.setItem(FLAG, "1"); else ls()?.removeItem(FLAG);
  emit();
}

function loadAll() {
  try { return JSON.parse(ls()?.getItem(KEY) || "{}") || {}; } catch { return {}; }
}
function saveAll(all) {
  ls()?.setItem(KEY, JSON.stringify(all));
  emit();
}

/** Escucha cambios (para useSyncExternalStore). */
export function subscribeReview(cb) {
  const onStorage = (e) => { if (!e.key || e.key === KEY || e.key === FLAG) cb(); };
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", onStorage); };
}
// Instantánea estable para useSyncExternalStore: cambia solo cuando cambia lo guardado
export const reviewSnapshot = () => `${reviewDemoOn() ? 1 : 0}|${ls()?.getItem(KEY) ?? ""}`;

/** Revisión de un pedido, o null (también null con el modo de prueba apagado). */
export function getReview(orderId) {
  if (!reviewDemoOn() || !orderId) return null;
  return loadAll()[orderId] ?? null;
}

/** Todas las revisiones (para la campana y los listados). */
export function listReviews() {
  if (!reviewDemoOn()) return [];
  return Object.entries(loadAll()).map(([id, r]) => ({ id, ...r }));
}

/** Estado de revisión que manda sobre el «borrador» del servidor, o null. */
export function reviewStatusOf(orderId) {
  const r = getReview(orderId);
  return r && REVIEW_STATES.includes(r.status) ? r.status : null;
}

const num = (v) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

/** Cantidad que vale para la línea: la del último rol que la puso (M/E > IC > comercial). */
export function effectiveQty(item, review) {
  const l = review?.lines?.[item.id];
  const me = num(l?.me?.qty), ic = num(l?.ic?.qty);
  if (me != null) return me;
  if (ic != null) return ic;
  return Number(item.final_qty) || 0;
}

/** Guarda la cantidad y/o nota de un rol ("com" | "ic" | "me") en una línea. */
export function setLineValue(orderId, itemId, roleKey, patch) {
  const all = loadAll();
  const r = all[orderId] ?? { status: "borrador", lines: {}, history: [] };
  const line = r.lines[itemId] ?? {};
  line[roleKey] = { ...(line[roleKey] ?? {}), ...patch };
  r.lines[itemId] = line;
  all[orderId] = r;
  saveAll(all);
}

/**
 * Cambio de estado de la revisión. `items` son las líneas del pedido (para guardar lo que propuso el comercial al enviar).
 * Devuelve la revisión actualizada. No toca el servidor: quien llama escribe la cantidad final al aprobar.
 */
export function transitionReview(order, to, { reason, user, role, items = [] } = {}) {
  const all = loadAll();
  const r = all[order.id] ?? { status: "borrador", lines: {}, history: [] };
  const from = r.status ?? "borrador";
  const who = user?.full_name || user?.email || "—";
  if (to === "revision_ic") {
    // Lo que propone el comercial queda fijado; IC y M/E empiezan de cero en cada envío
    const lines = {};
    for (const it of items) {
      const prev = r.lines?.[it.id] ?? {};
      lines[it.id] = { com: { qty: Number(it.final_qty) || 0, note: prev.com?.note ?? "" } };
    }
    r.lines = lines;
    r.rejection = null;
  }
  if (to === "borrador" && from !== "borrador") r.rejection = { by: who, role, reason: reason ?? "", when: new Date().toISOString(), from };
  r.status = to;
  r.order = { code: order.id.slice(-6).toUpperCase(), supplier_name: order.supplier_name ?? "", created_by: order.created_by ?? "" };
  r.history = [{ who, role, when: new Date().toISOString(), from, to, reason: reason ?? null }, ...(r.history ?? [])].slice(0, 100);
  all[order.id] = r;
  saveAll(all);
  return r;
}

/** Tras «Enviar al proveedor» (servidor real): la revisión queda solo como historial. */
export function closeReview(orderId, { user } = {}) {
  const all = loadAll();
  const r = all[orderId];
  if (!r) return;
  r.history = [{ who: user?.full_name || user?.email || "—", when: new Date().toISOString(), from: r.status, to: "enviado_proveedor", reason: null }, ...(r.history ?? [])];
  r.status = "enviado";
  saveAll(all);
}

export function clearReview(orderId) {
  const all = loadAll();
  delete all[orderId];
  saveAll(all);
}
