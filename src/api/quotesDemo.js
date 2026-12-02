// SERVIDOR SIMULADO de Ofertas del proveedor (/supplier-quotes). Solo se usa mientras la API de REAB no tenga el recurso
// (responde 404): hace de backend en este navegador para poder usar y probar el flujo. Aplica las mismas reglas que el
// contrato (BACKEND_2_CAMBIOS_REDISENO_COMPRAS.md §3): transiciones por rol, líneas bloqueadas desde «Pendiente IC» y,
// al aprobar, crea la operación (en el simulado de operaciones) y desestima las demás ofertas abiertas del mismo pedido.
// Cuando el backend publique /supplier-quotes este archivo deja de usarse y se puede borrar.
import { isValidTransition, missingToApprove, QUOTE_EDITABLE, QUOTE_OPEN, quoteStatusLabel } from "@/utils/quoteFlow";
import { computeComparison } from "@/utils/quoteComparison";
import { firstStep } from "@/utils/operationFlow";
import { demoCreate as demoCreateOperation } from "./operationsDemo";

const LS = "reab_demo_quotes_v1";
const DAY = 86400000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const daysFromToday = (n) => iso(Date.now() + n * DAY);
const sim = (v) => new Promise(r => setTimeout(() => r(v), 120));
const uid = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const err = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });

function seed() {
  // Ejemplos sin pedido (ofertas directas) para que la pantalla no salga vacía. Fechas relativas a hoy.
  const L = (n, name, qty, price, code) => ({ id: uid("qi"), internal_product_code: code ?? null, supplier_product_code: `P-${n}`, product_name: name, unit: "u", offered_qty: qty, unit_price: price, is_new_product: !code });
  const H = (days, from, to, who, reason) => ({ who, when: new Date(Date.now() - days * DAY).toISOString(), from, to, reason: reason ?? null });
  const base = (n, o) => ({
    id: `demoq-${n}`, code: `EJ${20 + n}-O26${String(n).padStart(2, "0")}`, supplier_id: null, purchase_order_id: null, origin: "directa",
    company: "ELINEAS", currency: "USD", received_date: daysFromToday(-n * 3), valid_until: daysFromToday(30 - n * 4),
    comercial: "Comercial 1", priority: null, document_url: null, analysis_url: null, notes: null, status_reason: null,
    operation_id: null, created_by: "ejemplo", created_at: new Date(Date.now() - n * 3 * DAY).toISOString(), example: true, ...o,
  });
  return [
    base(1, { supplier_name: "Proveedor ejemplo A", flow_type: "importacion", merchandise: "Aceite de cocina", status: "pendiente_ic",
      payment_terms: "20% confirmación / 80% al BL",
      items: [L(1, "Aceite de girasol 1 L", 2400, 1.85, "7501"), L(2, "Aceite de soja 900 ml", 1800, 1.6, "7502")],
      history: [H(6, null, "en_proceso", "Comercial 1"), H(4, "en_proceso", "pendiente_propuesta_comercial", "Comercial 1"), H(2, "pendiente_propuesta_comercial", "pendiente_ic", "Comercial 1")] }),
    base(2, { supplier_name: "Proveedor ejemplo B", flow_type: "mipyme_tcp", currency: "CUP", merchandise: "Artículos de limpieza", status: "en_proceso", comercial: "Comercial 2",
      items: [L(3, "Escoba plástica", 120, 450), L(4, "Detergente 1 kg", 300, 620, "8801")],
      history: [H(1, null, "en_proceso", "Comercial 2")] }),
    base(3, { supplier_name: "Proveedor ejemplo C", flow_type: "importacion", merchandise: "Pasta alimenticia", status: "rechazado_ic", currency: "EUR",
      status_reason: "El precio está por encima del último pagado; pedir mejora al proveedor.",
      items: [L(5, "Spaghetti 500 g", 5000, 0.62, "6101"), L(6, "Macarrones 500 g", 4000, 0.6, "6102")],
      history: [H(9, null, "en_proceso", "Comercial 1"), H(7, "en_proceso", "pendiente_propuesta_comercial", "Comercial 1"), H(6, "pendiente_propuesta_comercial", "pendiente_ic", "Comercial 1"),
        H(5, "pendiente_ic", "rechazado_ic", "Analista IC", "El precio está por encima del último pagado; pedir mejora al proveedor.")] }),
  ];
}

function load() {
  try { const raw = localStorage.getItem(LS); if (raw) return JSON.parse(raw); } catch { /* sin almacenamiento */ }
  const rows = seed(); save(rows); return rows;
}
function save(rows) { try { localStorage.setItem(LS, JSON.stringify(rows)); } catch { /* sin almacenamiento */ } }

// ── Lo que en producción calcula el servidor ──
function enrich(q, { orderItems = null, all = null } = {}) {
  const items = q.items ?? [];
  const total = items.reduce((s, i) => s + Number(i.offered_qty || 0) * Number(i.unit_price || 0), 0);
  let comparison = null;
  if (q.purchase_order_id && orderItems) {
    // último precio aprobado de ese producto con ese proveedor (en el simulado: otras ofertas aprobadas)
    const lastPaid = new Map();
    for (const o of (all ?? []).filter(x => x.id !== q.id && x.status === "aprobado" && (x.supplier_id ?? x.supplier_name) === (q.supplier_id ?? q.supplier_name))
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
      for (const i of o.items ?? []) lastPaid.set(String(i.internal_product_code || i.supplier_product_code || "").trim().toLowerCase(), Number(i.unit_price));
    }
    comparison = computeComparison(orderItems, items, lastPaid);
  }
  const { items: _omit, history: _h, ...head } = q;
  return { ...head, total_amount: Math.round(total * 100) / 100, items_count: items.length, items, comparison,
    is_valid: !q.valid_until || q.valid_until >= daysFromToday(0) };
}

export async function demoList(f = {}) {
  const all = load();
  let rows = all.map(q => enrich(q));
  const t = String(f.q ?? "").toLowerCase().trim();
  if (f.status) rows = rows.filter(q => q.status === f.status);
  if (f.status_in) { const s = String(f.status_in).split(","); rows = rows.filter(q => s.includes(q.status)); }
  if (f.supplier_id) rows = rows.filter(q => q.supplier_id === f.supplier_id);
  if (f.purchase_order_id) rows = rows.filter(q => q.purchase_order_id === f.purchase_order_id);
  if (f.comercial) rows = rows.filter(q => q.comercial === f.comercial);
  if (f.flow_type) rows = rows.filter(q => q.flow_type === f.flow_type);
  if (f.origin) rows = rows.filter(q => q.origin === f.origin);
  if (t) rows = rows.filter(q => [q.code, q.supplier_name, q.merchandise].some(v => String(v ?? "").toLowerCase().includes(t)));
  rows.sort((a, b) => String(b.received_date ?? "").localeCompare(String(a.received_date ?? "")));
  return sim({ rows, total: rows.length });
}

export async function demoGet(id, { orderItems } = {}) {
  const all = load();
  const q = all.find(x => x.id === id);
  if (!q) throw err(404, "No se encontró la oferta.");
  return sim(enrich(q, { orderItems, all }));
}

export async function demoCreate(body, user) {
  const rows = load();
  if (!body.supplier_id && !body.supplier_name) throw err(422, "Falta el proveedor.");
  if (!body.valid_until) throw err(422, "La fecha «Válida hasta» es obligatoria.");
  if (!body.currency) throw err(422, "Falta la moneda.");
  const yy = String(new Date().getFullYear()).slice(-2);
  const sameSupplier = rows.filter(q => (q.supplier_id && q.supplier_id === body.supplier_id) || q.supplier_name === body.supplier_name).length;
  const q = {
    id: uid("demoq"), code: `${body.supplier_code || "PRV"}-O${yy}${String(sameSupplier + 1).padStart(2, "0")}`,
    origin: body.purchase_order_id ? "pedido" : "directa", status: "en_proceso", status_reason: null, operation_id: null,
    received_date: daysFromToday(0), comercial: user?.full_name || user?.email || "Tú", created_by: user?.email ?? "tú",
    created_at: new Date().toISOString(), ...body, items: [],
    history: [{ who: user?.full_name || user?.email || "Tú", when: new Date().toISOString(), from: null, to: "en_proceso", reason: null }],
  };
  delete q.supplier_code;
  rows.unshift(q); save(rows);
  return sim(enrich(q));
}

export async function demoUpdate(id, patch) {
  const rows = load();
  const i = rows.findIndex(q => q.id === id);
  if (i < 0) throw err(404, "No se encontró la oferta.");
  if (rows[i].status === "aprobado" || rows[i].status === "desestimado") throw err(409, "La oferta está cerrada y ya no se puede editar.");
  const { status: _s, items: _i, history: _h, operation_id: _o, ...rest } = patch;   // estos campos solo los cambia el servidor
  rows[i] = { ...rows[i], ...rest };
  save(rows);
  return sim(enrich(rows[i]));
}

export async function demoDelete(id) {
  const rows = load();
  const q = rows.find(x => x.id === id);
  if (q && q.status !== "en_proceso") throw err(409, "Solo se puede borrar una oferta en proceso. Desestímala con un motivo.");
  save(rows.filter(x => x.id !== id));
  return sim(true);
}

/** Añade líneas (la importación y la entrada manual). `replace` borra antes las existentes. */
export async function demoSetItems(id, lines, { replace = false } = {}) {
  const rows = load();
  const i = rows.findIndex(q => q.id === id);
  if (i < 0) throw err(404, "No se encontró la oferta.");
  if (!QUOTE_EDITABLE.includes(rows[i].status)) throw err(409, "Las líneas están bloqueadas: la oferta ya está en revisión.");
  const nuevas = lines.map(l => ({ id: uid("qi"), unit: "u", is_new_product: false, ...l }));
  rows[i] = { ...rows[i], items: replace ? nuevas : [...(rows[i].items ?? []), ...nuevas] };
  save(rows);
  return sim(enrich(rows[i]));
}

export async function demoUpdateItem(id, itemId, patch) {
  const rows = load();
  const i = rows.findIndex(q => q.id === id);
  if (i < 0) throw err(404, "No se encontró la oferta.");
  if (!QUOTE_EDITABLE.includes(rows[i].status)) throw err(409, "Las líneas están bloqueadas: la oferta ya está en revisión.");
  rows[i] = { ...rows[i], items: (rows[i].items ?? []).map(it => (it.id === itemId ? { ...it, ...patch } : it)) };
  save(rows);
  return sim(true);
}

export async function demoDeleteItem(id, itemId) {
  const rows = load();
  const i = rows.findIndex(q => q.id === id);
  if (i < 0) throw err(404, "No se encontró la oferta.");
  if (!QUOTE_EDITABLE.includes(rows[i].status)) throw err(409, "Las líneas están bloqueadas: la oferta ya está en revisión.");
  rows[i] = { ...rows[i], items: (rows[i].items ?? []).filter(it => it.id !== itemId) };
  save(rows);
  return sim(true);
}

/** Cambio de estado. `role`: comercial | analista | revisor | admin. Al aprobar crea la operación. */
export async function demoTransition(id, to, { reason = null, role, user } = {}) {
  const rows = load();
  const i = rows.findIndex(q => q.id === id);
  if (i < 0) throw err(404, "No se encontró la oferta.");
  const q = rows[i];
  if (!isValidTransition(q.status, to, role)) throw err(409, `No se puede pasar de «${quoteStatusLabel(q.status)}» a «${quoteStatusLabel(to)}» con tu perfil.`, { code: "INVALID_TRANSITION" });
  const needsReason = ["rechazado_ic", "rechazado_me", "desestimado", "concurrencia", "no_prioridad"].includes(to) || role === "admin";
  if (needsReason && !String(reason ?? "").trim()) throw err(422, "Escribe el motivo.");
  if (to === "pendiente_ic" && !(q.items ?? []).length) throw err(422, "La oferta no tiene líneas: cárgalas antes de enviarla a IC.");
  const who = user?.full_name || user?.email || "Tú";
  let operation = null;

  if (to === "aprobado") {
    const falta = missingToApprove(q);
    if (falta.length) throw err(422, `Faltan datos para aprobar: ${falta.map(f => f.label).join(", ")}.`, { code: "MISSING_FIELDS", details: { fields: falta.map(f => f.key) } });
    const total = (q.items ?? []).reduce((s, it) => s + Number(it.offered_qty || 0) * Number(it.unit_price || 0), 0);
    operation = await demoCreateOperation({
      supplier_quote_id: q.id, supplier_quote_code: q.code, supplier_id: q.supplier_id, supplier_name: q.supplier_name,
      purchase_order_id: q.purchase_order_id, flow_type: q.flow_type, company: q.company, comercial: q.comercial,
      merchandise: q.merchandise, total_amount: Math.round(total * 100) / 100, currency: q.currency, payment_terms: q.payment_terms ?? null,
      origin_country: q.origin_country ?? null, status: firstStep(q.flow_type),
    });
    // Las demás ofertas abiertas del mismo pedido se desestiman
    if (q.purchase_order_id) {
      for (const o of rows) {
        if (o.id !== q.id && o.purchase_order_id === q.purchase_order_id && QUOTE_OPEN.includes(o.status)) {
          o.history = [...(o.history ?? []), { who: "Sistema", when: new Date().toISOString(), from: o.status, to: "desestimado", reason: `Se aprobó la oferta ${q.code}` }];
          o.status = "desestimado"; o.status_reason = `Se aprobó la oferta ${q.code}`;
        }
      }
    }
  }

  rows[i] = {
    ...q, status: to, status_reason: reason ? String(reason).trim() : (to.startsWith("rechazado") ? q.status_reason : null),
    operation_id: operation?.id ?? q.operation_id,
    history: [...(q.history ?? []), { who, when: new Date().toISOString(), from: q.status, to, reason: reason ? String(reason).trim() : null }],
  };
  save(rows);
  return sim({ data: enrich(rows[i]), operation });
}

export async function demoHistory(id) {
  const q = load().find(x => x.id === id);
  return sim([...(q?.history ?? [])].reverse());
}
