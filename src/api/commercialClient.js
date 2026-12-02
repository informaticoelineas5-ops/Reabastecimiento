// Recursos del proceso comercial que el backend ya publica: importadoras, créditos a favor, precios de la competencia y eventos de la
// agenda. Hablan directo con la API de REAB (sin servidor simulado). Si un recurso aún no existe (404) devuelven `missing: true`
// para que la pantalla lo diga en vez de fallar.
import { reabRequest } from "./reabApiClient";
import { EXAMPLE_IMPORTERS, EXAMPLE_CREDITS } from "./exampleData";

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);
const clean = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "all"));
const rowsOf = (res) => { const d = unwrap(res); return Array.isArray(d) ? d : (d?.rows ?? d?.items ?? []); };

async function safeList(path, params) {
  try { return { rows: rowsOf(await reabRequest("GET", path, { params })), missing: false }; }
  catch (e) { if (e?.status === 404) return { rows: [], missing: true }; throw e; }
}

// ── Nombres de proveedores e importadoras (las operaciones y los créditos traen solo el id) ──
let lookupCache = { at: 0, suppliers: new Map(), importers: new Map() };
export async function getLookups(force = false) {
  if (!force && Date.now() - lookupCache.at < 5 * 60 * 1000) return lookupCache;
  const [s, i] = await Promise.all([
    reabRequest("GET", "/suppliers", { params: { pageSize: 5000, count: "none", fields: "id,name,code" } }).then(rowsOf).catch(() => []),
    reabRequest("GET", "/importers", { params: { pageSize: 200, count: "none" } }).then(rowsOf).catch(() => []),
  ]);
  lookupCache = { at: Date.now(), suppliers: new Map(s.map(x => [x.id, x])), importers: new Map(i.map(x => [x.id, x])) };
  return lookupCache;
}
export const resetLookups = () => { lookupCache.at = 0; };

// ── Importadoras ──
/** `examples: true` (solo para la pantalla de Importadoras): si el servidor no tiene ninguna, devuelve datos de ejemplo con `example: true`. */
export async function listImporters({ examples = false } = {}) {
  const r = await safeList("/importers", { pageSize: 200, sortBy: "name", sortOrder: "asc" });
  return examples && !r.missing && r.rows.length === 0 ? { rows: EXAMPLE_IMPORTERS, missing: false, example: true } : r;
}
export async function createImporter(body) { resetLookups(); return unwrap(await reabRequest("POST", "/importers", { body })); }
export async function updateImporter(id, body) { resetLookups(); return unwrap(await reabRequest("PATCH", `/importers/${id}`, { body })); }
export async function getImportersSummary() {
  try { const d = unwrap(await reabRequest("GET", "/reports/importers-summary")); return Array.isArray(d) ? d : (d?.rows ?? []); }
  catch (e) { if (e?.status === 404) return []; throw e; }
}

// ── Créditos a favor ──
/** `examples: true` (solo para la pantalla de Créditos): si el servidor no tiene ninguno, devuelve datos de ejemplo con `example: true`. */
export async function listCredits(filters = {}, { examples = false } = {}) {
  const r = await safeList("/supplier-credits", { pageSize: 200, count: "none", sortBy: "created_at", sortOrder: "desc", ...clean(filters) });
  return examples && !r.missing && r.rows.length === 0 && !Object.keys(clean(filters)).length ? { rows: EXAMPLE_CREDITS, missing: false, example: true } : r;
}
/** { supplier_id, amount, currency, operation_code?, reference_doc?, concept?, status? } */
export async function createCredit(body) { return unwrap(await reabRequest("POST", "/supplier-credits", { body })); }
export async function updateCredit(id, body) { return unwrap(await reabRequest("PATCH", `/supplier-credits/${id}`, { body })); }

// ── Precios de la competencia (anotados a mano) ──
/** Última observación de cada competidor para varios códigos: Map(codigo → [observaciones]). */
export async function getLatestCompetitorPrices(codes, maxAgeDays) {
  const list = [...new Set((codes ?? []).map(c => String(c ?? "").trim()).filter(Boolean))].slice(0, 500);
  const out = new Map();
  if (!list.length) return out;
  try {
    const rows = rowsOf(await reabRequest("GET", "/competitor-prices/latest", { params: clean({ product_codes: list.join(","), max_age_days: maxAgeDays }) }));
    for (const r of rows) { const k = String(r.product_code); if (!out.has(k)) out.set(k, []); out.get(k).push(r); }
  } catch (e) { if (e?.status !== 404) throw e; }
  return out;
}
/** { product_code, competitor, price, currency, observed_on, source?, notes? } */
export async function createCompetitorPrice(body) { return unwrap(await reabRequest("POST", "/competitor-prices", { body })); }
export async function listCompetitorHistory(code) { return safeList("/competitor-prices", { pageSize: 50, product_code: code, sortBy: "observed_on", sortOrder: "desc" }); }

// ── Agenda calculada por el servidor ──
// Tipos: contacto_programado, oferta_por_vencer, oferta_vencida, eta_vencida, pago_pendiente, extraccion_pendiente, devolucion_contenedor.
// La forma exacta de cada evento no está en la documentación, así que se leen varios nombres posibles.
export async function listServerAgendaEvents(params = {}) {
  try {
    const d = unwrap(await reabRequest("GET", "/agenda/events", { params: clean(params) }));
    const arr = Array.isArray(d) ? d : (d?.events ?? d?.rows ?? []);
    return arr.map(normalizeAgendaEvent).filter(e => e.date);
  } catch (e) { if (e?.status === 404) return []; throw e; }
}
function normalizeAgendaEvent(e) {
  const pick = (...ks) => { for (const k of ks) if (e?.[k] != null && e[k] !== "") return e[k]; return null; };
  const type = pick("type", "event_type", "kind");
  const id = pick("entity_id", "operation_id", "offer_id", "supplier_id", "ref_id");
  const detail = pick("detail", "details", "description", "message", "text", "reason");
  const kind = String(type ?? "");
  const link = pick("link", "url", "path")
    ?? (/oferta/.test(kind) && id ? `/procurement/SupplierOfferDetail/${id}` : null)
    ?? (/(eta|pago|extraccion|devolucion)/.test(kind) && id ? `/procurement/OperationDetail/${id}` : null);
  return {
    type, date: String(pick("date", "due_date", "event_date", "when", "at") ?? "").slice(0, 10),
    title: String(pick("title", "label", "name", "supplier_name", "code", "operation_code", "offer_name") ?? "—"),
    link, detail: detail ? String(detail) : null, server: true,
  };
}
