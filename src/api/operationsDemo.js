// SERVIDOR SIMULADO de operaciones. Solo se usa mientras la API de REAB no tenga /operations (responde 404): hace de
// backend en este navegador para que las pantallas se puedan ver y probar. Aquí viven los cálculos que en producción
// hará el servidor (% pagado, días, semáforo de Mariel, resúmenes); las pantallas NO los repiten. Cuando el backend
// publique /operations, este archivo deja de usarse y se puede borrar junto con la bandera de «datos de ejemplo».
import { ESTADOS_OPERACION } from "@/data/catalogos";
import { demoAggregates } from "./containersClient";
import { stepsFor, nextSteps, prevStep, OP_EXIT_FINAL, OP_EXIT_PAUSE, OP_RETIRED, missingFieldsFor } from "@/utils/operationFlow";

const LS = "reab_demo_operations_v3";   // v3: sin «Oferta en Proceso»/«Negociación» (rediseño nov‑2026)
const DAY = 86400000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const daysFromToday = (n) => iso(Date.now() + n * DAY);
const diffDays = (a, b) => Math.round((new Date(a) - new Date(b)) / DAY);

// Umbrales del semáforo (en producción son configurables en el servidor)
const LIMITS = { seco: { extraction: 15, return: 30 }, congelado: { extraction: 7, return: 10 } };

function seed() {
  // Datos de ejemplo para ver cómo queda el módulo mientras no se migre el histórico. Todas las fechas son relativas a hoy.
  const mk = (n, o) => ({
    id: `demo-${n}`, code: `EJ${10 + n}-26${String(n).padStart(2, "0")}`, flow_type: "importacion", company: "ELINEAS",
    currency: "USD", cargo_type: "seco", payments: [], history: [], created_at: new Date(Date.now() - (30 + n * 6) * DAY).toISOString(), ...o,
  });
  const P = (n, d, amount, currency, status = "pagado", method = "Transferencia exterior") => ({ n, date: daysFromToday(d), amount, currency, method, status });
  const H = (days, field, from, to, who = "Comercial 1") => ({ who, when: new Date(Date.now() - days * DAY).toISOString(), field, from, to });
  const ST = (name) => `Importadora Ejemplo ${name}`;
  return [
    mk(1, { supplier_name: "Proveedor ejemplo A", comercial: "Comercial 1", merchandise: "Aceite de cocina", origin_country: "España", status: "Primer pago proveedor", destination_warehouse: "Thaba", importer: ST("Norte"),
      total_amount: 48000, payment_terms: "20% confirmación / 80% al BL", ets: daysFromToday(25), eta: daysFromToday(58) }),
    mk(2, { supplier_name: "Proveedor ejemplo B", comercial: "Comercial 2", merchandise: "Pasta alimenticia", origin_country: "Italia", status: "Pospuesta", paused_from_status: "Primer pago proveedor", destination_warehouse: "Latino", importer: ST("Sur"),
      total_amount: 36000, currency: "EUR", payment_terms: "Anticipado", ets: daysFromToday(35), eta: daysFromToday(70) }),
    mk(3, { supplier_name: "Proveedor ejemplo C", comercial: "Comercial 1", merchandise: "Detergente", origin_country: "México", status: "Primer pago proveedor", destination_warehouse: "Hacendado", importer: ST("Este"),
      total_amount: 29500, payment_terms: "20% confirmación / 80% antes de la llegada a puerto", ets: daysFromToday(20), eta: daysFromToday(52),
      payments: [P(1, -3, 5900), P(2, 30, 23600, "USD", "pendiente")], history: [H(3, "status", "Negociación proveedor", "Primer pago proveedor")] }),
    mk(4, { supplier_name: "Proveedor ejemplo D", comercial: "Comercial 3", merchandise: "Pollo congelado", origin_country: "Brasil", cargo_type: "congelado", status: "Producción", destination_warehouse: "Thaba", importer: ST("Norte"),
      total_amount: 120000, payment_terms: "20% confirmación / 80% al BL", ets: daysFromToday(10), eta: daysFromToday(40), company: "SUMI",
      payments: [P(1, -20, 24000), P(2, 5, 96000, "USD", "pendiente")] }),
    mk(5, { supplier_name: "Proveedor ejemplo E", comercial: "Comercial 2", merchandise: "Conservas", origin_country: "China", status: "Booking", destination_warehouse: "Latino", importer: ST("Sur"),
      total_amount: 52000, payment_terms: "20% confirmación / 80% previo al embarque", ets: daysFromToday(12), eta: daysFromToday(55), payments: [P(1, -4, 10400)] }),
    mk(6, { supplier_name: "Proveedor ejemplo F", comercial: "Comercial 1", merchandise: "Arroz", origin_country: "Vietnam", status: "Tránsito",
      total_amount: 64000, payment_terms: "20% confirmación / 80% al BL", ets: daysFromToday(-20), eta: daysFromToday(14), bl_number: "BL-EJ-0006", container_number: "CONT0000006",
      importer: ST("Norte"), forwarder: "Naviera Ejemplo", destination_warehouse: "Thaba", payments: [P(1, -50, 12800), P(2, -8, 51200)],
      docs_delivered_economia: "pendiente", health_release: "pendiente",
      history: [H(50, "status", "Primer pago proveedor", "Producción"), H(20, "status", "Booking", "Tránsito"), H(8, "bl_number", null, "BL-EJ-0006")] }),
    mk(7, { supplier_name: "Proveedor ejemplo G", comercial: "Comercial 4", merchandise: "Galletas", origin_country: "Colombia", status: "Tránsito",
      total_amount: 31000, payment_terms: "30% confirmación / 70% arribo", ets: daysFromToday(-45), eta: daysFromToday(-4), bl_number: "BL-EJ-0007", container_number: "CONT0000007",
      importer: ST("Sur"), forwarder: "Naviera Ejemplo", destination_warehouse: "Latino", payments: [P(1, -60, 9300), P(2, -10, 21700)] }),
    mk(8, { supplier_name: "Proveedor ejemplo H", comercial: "Comercial 2", merchandise: "Jabones", origin_country: "Turquía", status: "Def Importadora",
      total_amount: 27500, ets: daysFromToday(-50), eta: daysFromToday(-11), bl_number: "BL-EJ-0008", container_number: "CONT0000008", importer: ST("Este"),
      destination_warehouse: "Hacendado", payments: [P(1, -70, 27500)], docs_delivered_economia: "ok", health_release: "pendiente", veterinary_release: "no_aplica" }),
    mk(9, { supplier_name: "Proveedor ejemplo I", comercial: "Comercial 3", merchandise: "Refrescos", origin_country: "Panamá", status: "Pago Importadora",
      total_amount: 41000, ets: daysFromToday(-40), eta: daysFromToday(-8), bl_number: "BL-EJ-0009", container_number: "CONT0000009", importer: ST("Norte"),
      destination_warehouse: "Thaba", payments: [P(1, -65, 41000)], docs_delivered_economia: "ok", health_release: "ok" }),
    mk(10, { supplier_name: "Proveedor ejemplo J", comercial: "Comercial 1", merchandise: "Cerveza en botella", origin_country: "Alemania", currency: "EUR", status: "Liberación Importadora",
      total_amount: 88000, ets: daysFromToday(-60), eta: daysFromToday(-22), bl_number: "BL-EJ-0010", container_number: "CONT0000010", importer: ST("Sur"), forwarder: "Naviera Ejemplo",
      destination_warehouse: "Latino", payments: [P(1, -90, 17600, "EUR"), P(2, -40, 70400, "EUR")], docs_delivered_economia: "ok", health_release: "ok", veterinary_release: "no_aplica",
      history: [H(22, "status", "Tránsito", "Def Importadora"), H(12, "status", "Def Importadora", "Contratación Importadora"), H(5, "status", "Contratación Importadora", "Liberación Importadora", "Comercial 2")] }),
    mk(11, { supplier_name: "Proveedor ejemplo K", comercial: "Comercial 4", merchandise: "Lácteos", origin_country: "Uruguay", cargo_type: "congelado", status: "Canal Rojo",
      total_amount: 74000, ets: daysFromToday(-48), eta: daysFromToday(-12), bl_number: "BL-EJ-0011", container_number: "CONT0000011", importer: ST("Este"),
      destination_warehouse: "Thaba", payments: [P(1, -80, 14800), P(2, -35, 59200)], docs_delivered_economia: "ok", health_release: "ok", veterinary_release: "pendiente" }),
    mk(12, { supplier_name: "Proveedor ejemplo L", comercial: "Comercial 3", merchandise: "Helados", origin_country: "Italia", cargo_type: "congelado", currency: "EUR", status: "Extracción",
      total_amount: 22000, ets: daysFromToday(-50), eta: daysFromToday(-9), bl_number: "BL-EJ-0012", container_number: "CONT0000012", importer: ST("Norte"),
      destination_warehouse: "Thaba", payments: [P(1, -80, 4400, "EUR"), P(2, -40, 17600, "EUR")], docs_delivered_economia: "ok", health_release: "ok", veterinary_release: "no_aplica" }),
    mk(13, { supplier_name: "Proveedor ejemplo M", comercial: "Comercial 2", merchandise: "Aceite de girasol", origin_country: "Ucrania", status: "Recibido almacén",
      total_amount: 64000, ets: daysFromToday(-90), eta: daysFromToday(-40), received_date: daysFromToday(-24), container_return_date: daysFromToday(-20), bl_number: "BL-EJ-0013",
      container_number: "CONT0000013", importer: ST("Sur"), destination_warehouse: "Hacendado", payments: [P(1, -120, 64000)],
      docs_delivered_economia: "ok", health_release: "ok", veterinary_release: "no_aplica", phytosanitary_release: "ok",
      history: [H(40, "status", "Tránsito", "Def Importadora"), H(24, "status", "Extracción", "Recibido almacén", "Inventario 1")] }),
    mk(14, { supplier_name: "Proveedor ejemplo N", comercial: "Comercial 1", merchandise: "Harina de trigo", origin_country: "Canadá", status: "Recibido almacén",
      total_amount: 39000, ets: daysFromToday(-95), eta: daysFromToday(-45), received_date: daysFromToday(-33), bl_number: "BL-EJ-0014", container_number: "CONT0000014",
      importer: ST("Este"), destination_warehouse: "Latino", payments: [P(1, -110, 11700), P(2, -60, 27300)], docs_delivered_economia: "ok", health_release: "ok" }),
    mk(15, { flow_type: "plaza", supplier_name: "Proveedor ejemplo O", comercial: "Comercial 3", merchandise: "Refrescos nacionales", origin_country: "Cuba", currency: "CUP",
      status: "X Cargar", total_amount: 180000, payment_terms: "A la carga", destination_warehouse: "Latino" }),
    mk(16, { flow_type: "plaza", supplier_name: "Proveedor ejemplo P", comercial: "Comercial 3", merchandise: "Harina y azúcar", origin_country: "Cuba", currency: "CUP", status: "Cargado",
      total_amount: 95000, payment_terms: "A la carga", destination_warehouse: "Thaba", payments: [P(1, -2, 95000, "CUP", "pagado", "Transferencia")] }),
    mk(17, { flow_type: "mipyme_tcp", supplier_name: "Proveedor ejemplo Q", comercial: "Comercial 4", merchandise: "Escobas y artículos de aseo", origin_country: "Cuba", currency: "CUP",
      status: "Recibido almacén", total_amount: 42000, received_date: daysFromToday(-6), destination_warehouse: "Hacendado", payments: [P(1, -9, 42000, "CUP", "pagado", "Efectivo")] }),
    mk(18, { flow_type: "nacional", company: "TETE", supplier_name: "Proveedor ejemplo R", comercial: "Comercial 4", merchandise: "Bebidas", origin_country: "Cuba", currency: "CUP",
      status: "X Confirmación Entrega", total_amount: 310000, destination_warehouse: "Thaba", payments: [P(1, -15, 155000, "CUP", "pagado", "Transferencia"), P(2, 10, 155000, "CUP", "pendiente", "Transferencia")] }),
    mk(19, { supplier_name: "Proveedor ejemplo S", comercial: "Comercial 1", merchandise: "Café", origin_country: "Colombia", status: "Desestimada", total_amount: 15000 }),
    mk(20, { supplier_name: "Proveedor ejemplo T", comercial: "Comercial 2", merchandise: "Bicicletas", origin_country: "China", status: "Pospuesta", paused_from_status: "Booking", total_amount: 66000, ets: daysFromToday(90), eta: daysFromToday(130) }),
  ];
}

function load() {
  try { const raw = localStorage.getItem(LS); if (raw) return JSON.parse(raw); } catch { /* sin almacenamiento */ }
  const rows = seed();
  save(rows);
  return rows;
}
function save(rows) { try { localStorage.setItem(LS, JSON.stringify(rows)); } catch { /* sin almacenamiento */ } }

// ── Lo que en producción calcula el servidor ──
const LLEGADA = ESTADOS_OPERACION.findIndex(e => e.value === "Def Importadora");   // desde aquí el barco ya llegó
function enrich(op) {
  const today = daysFromToday(0);
  const paid = (op.payments ?? []).filter(p => p.status === "pagado").reduce((s, p) => s + Number(p.amount || 0), 0);
  const idx = ESTADOS_OPERACION.findIndex(e => e.value === op.status);
  const recibido = op.status === "Recibido almacén" || !!op.received_date;
  const arrived = op.eta && (idx >= LLEGADA || (op.status === "Tránsito" && op.eta <= today));
  const lim = LIMITS[op.cargo_type] ?? LIMITS.seco;
  const days_since_arrival = arrived ? Math.max(0, diffDays(today, op.eta)) : null;
  let port_alert = "ok";
  if (op.flow_type === "importacion" && arrived) {
    if (!recibido && days_since_arrival > lim.extraction) port_alert = "overdue_extraction";
    else if (recibido && !op.container_return_date && days_since_arrival > lim.return) port_alert = "overdue_return";
    else if (!recibido && days_since_arrival >= Math.floor(lim.extraction * 0.7)) port_alert = "warning";
  }
  // Con contenedores, el semáforo y la llegada salen de ellos (contrato §4.3 / §5.3)
  const agg = op.flow_type === "importacion" ? demoAggregates([op]).get(op.id) : null;
  if (agg) { port_alert = agg.port_alert ?? "ok"; }
  return {
    ...op,
    ...(agg ? { containers_count: agg.containers_count, containers_received: agg.containers_received, containers_progress: agg.containers_progress } : {}),
    paid_amount: paid,
    paid_pct: op.total_amount ? Math.round((paid / op.total_amount) * 1000) / 10 : null,
    days_payment_to_received: op.received_date && op.payments?.[0]?.date ? diffDays(op.received_date, op.payments[0].date) : null,
    days_in_transit: op.eta && op.ets ? diffDays(op.eta, op.ets) : null,
    days_eta_to_received: op.received_date && op.eta ? diffDays(op.received_date, op.eta) : null,
    days_since_arrival: agg ? agg.days_since_arrival : days_since_arrival, port_alert,
    eta_overdue: !!op.eta && op.eta < today && !recibido && !["Desestimada", "Pospuesta"].includes(op.status),
  };
}

const sim = (v) => new Promise(r => setTimeout(() => r(v), 150));

export async function demoList(f = {}) {
  let rows = load().map(enrich);
  const q = (f.search || "").toLowerCase();
  if (f.flow_type)  rows = rows.filter(o => o.flow_type === f.flow_type);
  if (f.status)     rows = rows.filter(o => o.status === f.status);
  if (f.comercial)  rows = rows.filter(o => o.comercial === f.comercial);
  if (f.company)    rows = rows.filter(o => o.company === f.company);
  if (f.port_alert) rows = rows.filter(o => o.port_alert === f.port_alert);
  if (f.overdue === "true") rows = rows.filter(o => o.eta_overdue);
  if (q) rows = rows.filter(o => [o.code, o.supplier_name, o.merchandise, o.bl_number, o.container_number].some(v => (v || "").toLowerCase().includes(q)));
  return sim({ rows, total: rows.length });
}
export async function demoGet(id) {
  const op = load().find(o => o.id === id);
  if (!op) { const e = new Error("No existe"); e.status = 404; throw e; }
  return sim(enrich(op));
}
export async function demoPatch(id, patch) {
  const rows = load();
  const i = rows.findIndex(o => o.id === id);
  if (i < 0) { const e = new Error("No existe"); e.status = 404; throw e; }
  const prev = rows[i];
  const history = [...(prev.history ?? [])];
  for (const [k, v] of Object.entries(patch)) {
    if (k === "payments") continue;
    if (prev[k] !== v) history.push({ who: "Tú (ejemplo)", when: new Date().toISOString(), field: k, from: prev[k] ?? null, to: v ?? null });
  }
  rows[i] = { ...prev, ...patch, history, ...(patch.status === "Recibido almacén" && !prev.received_date && !patch.received_date ? { received_date: daysFromToday(0) } : {}) };
  save(rows);
  return sim(enrich(rows[i]));
}
export async function demoAddPayment(id, payment) {
  const rows = load();
  const i = rows.findIndex(o => o.id === id);
  const prev = rows[i];
  const payments = [...(prev.payments ?? [])];
  if (payments.length >= 3) { const e = new Error("Máximo 3 cuotas por operación"); e.status = 422; throw e; }
  payments.push({ ...payment, n: payments.length + 1 });
  const history = [...(prev.history ?? []), { who: "Tú (ejemplo)", when: new Date().toISOString(), field: "payments", from: null, to: `Cuota ${payments.length}: ${payment.amount} ${payment.currency}` }];
  rows[i] = { ...prev, payments, history };
  save(rows);
  return sim(enrich(rows[i]));
}
export async function demoHistory(id) {
  const op = load().find(o => o.id === id);
  return sim([...(op?.history ?? [])].reverse());
}
export async function demoCreate(body) {
  const rows = load();
  const n = rows.length + 1;
  const op = { id: `demo-${Date.now()}`, code: `EJ-26${String(n).padStart(2, "0")}`, currency: "USD", cargo_type: "seco", payments: [], history: [], created_at: new Date().toISOString(), status: stepsFor(body.flow_type)[0].value, ...body };
  if (body.supplier_quote_id) op.history = [{ who: "Sistema", when: op.created_at, field: "status", from: null, to: `${op.status} (creada al aprobar la oferta ${body.supplier_quote_code ?? ""})`.trim() }];
  rows.push(op); save(rows);
  return sim(enrich(op));
}

// Resumen de operaciones agrupado (equivalente a sus tablas dinámicas)
export async function demoOperationsSummary(groupBy = "status") {
  const rows = load().map(enrich);
  const key = { status: "status", comercial: "comercial", origin: "origin_country", supplier: "supplier_name", importer: "importer", month: (o) => (o.created_at || "").slice(0, 7) }[groupBy] ?? "status";
  const get = typeof key === "function" ? key : (o) => o[key];
  const groups = new Map();
  for (const o of rows) {
    const k = get(o) || "—";
    const g = groups.get(k) ?? { key: k, label: k, operations: 0, amount_by_currency: {}, _t: [], _p: [], _e: [] };
    g.operations++;
    g.amount_by_currency[o.currency] = (g.amount_by_currency[o.currency] ?? 0) + (o.total_amount || 0);
    if (o.days_in_transit != null) g._t.push(o.days_in_transit);
    if (o.days_payment_to_received != null) g._p.push(o.days_payment_to_received);
    if (o.days_eta_to_received != null) g._e.push(o.days_eta_to_received);
    groups.set(k, g);
  }
  const avg = (a) => (a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null);
  const out = [...groups.values()].map(({ _t, _p, _e, ...g }) => ({ ...g, avg_days_in_transit: avg(_t), avg_days_payment_to_received: avg(_p), avg_days_eta_to_received: avg(_e) }));
  return sim({ rows: out, totals: { operations: rows.length, eta_overdue: rows.filter(o => o.eta_overdue).length, port_overdue: rows.filter(o => o.port_alert.startsWith("overdue")).length } });
}

// Resumen de la cartera de proveedores. Las operaciones por proveedor no existen en el simulado (null → «—»).
export async function demoSuppliersSummary(groupBy, suppliers = []) {
  const keyOf = {
    comercial:        (s) => s.comercial,
    category:         (s) => s.supplier_category,
    type:             (s) => s.supplier_type,
    commercialization:(s) => (s.comercializacion_type || "").split(",")[0]?.trim(),
  }[groupBy] ?? ((s) => s.comercial);
  const groups = new Map();
  for (const s of suppliers) {
    const k = keyOf(s) || "Sin asignar";
    const g = groups.get(k) ?? { key: k, label: k, suppliers: 0, active: 0, operations: null };
    g.suppliers++; if (s.is_active !== false) g.active++;
    groups.set(k, g);
  }
  const rows = [...groups.values()].sort((a, b) => b.suppliers - a.suppliers);
  return sim({ rows, totals: { suppliers: suppliers.length, active: suppliers.filter(s => s.is_active !== false).length, operations: null } });
}

/** Operaciones creadas en este navegador al aprobar una Oferta del simulado (se muestran junto a las reales). */
export async function demoListFromQuotes() {
  return sim(load().filter(o => o.supplier_quote_id).map(enrich));
}

/**
 * Cambio de estado con las reglas del contrato §4.1: solo al paso siguiente (o saltando uno opcional), salidas con motivo,
 * «Pospuesta» recuerda el paso y al reanudar vuelve a él, retroceder solo admin.
 */
export async function demoTransition(id, to, { reason = null, isAdmin = false, who = "Tú (ejemplo)" } = {}) {
  const rows = load();
  const i = rows.findIndex(o => o.id === id);
  if (i < 0) { const e = new Error("No existe"); e.status = 404; throw e; }
  const op = rows[i];
  const fail = (status, msg, extra) => { const e = new Error(msg); e.status = status; Object.assign(e, extra ?? {}); throw e; };
  const txt = String(reason ?? "").trim();
  let patch = { status: to };
  if (to === OP_EXIT_FINAL || to === OP_EXIT_PAUSE) {
    if (op.status === OP_EXIT_FINAL) fail(409, "La operación está desestimada.");
    if (!txt) fail(422, "Escribe el motivo.");
    if (to === OP_EXIT_PAUSE) patch.paused_from_status = op.status;
  } else if (OP_RETIRED.includes(op.status)) {
    if (!stepsFor(op.flow_type).some(s => s.value === to)) fail(409, `«${to}» no es un paso de esta operación.`);
  } else if (op.status === OP_EXIT_PAUSE) {
    const back = op.paused_from_status || stepsFor(op.flow_type)[0].value;
    if (to !== back && !isAdmin) fail(409, `Al reanudar, la operación vuelve a «${back}».`);
    patch.paused_from_status = null;
  } else {
    const allowed = nextSteps(op).map(s => s.value);
    const back = prevStep(op)?.value;
    if (!allowed.includes(to) && !(isAdmin && to === back)) fail(409, `No se puede pasar de «${op.status}» a «${to}»: los pasos van en orden.`, { code: "INVALID_TRANSITION" });
    if (to === back && !txt) fail(422, "Escribe el motivo para retroceder.");
    const falta = allowed.includes(to) ? missingFieldsFor(op, to) : [];
    if (falta.length) fail(422, `Faltan datos para pasar a «${to}»: ${falta.join(", ")}.`, { code: "MISSING_FIELDS", details: { fields: falta } });
    if (["Recibido almacén", "Cargado"].includes(to) && !op.received_date) patch.received_date = daysFromToday(0);
  }
  const history = [...(op.history ?? []), { who, when: new Date().toISOString(), field: "status", from: op.status, to: txt ? `${to} · ${txt}` : to }];
  rows[i] = { ...op, ...patch, history };
  save(rows);
  return sim(enrich(rows[i]));
}
