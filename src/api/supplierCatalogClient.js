// Funciones del backend sobre catálogos y proveedores que antes no se usaban:
//  - Búsqueda de un producto en TODOS los catálogos: GET /supplier-offer-items/search
//  - Marca «descontinuado» de una línea de catálogo: PATCH /supplier-offer-items/{id} { discontinued }
//  - Historial de precios del proveedor (Ofertas aprobadas): GET /suppliers/{id}/price-history
//  - Desactivar un proveedor con motivo: DELETE /suppliers/{id} { reason }
// Si una ruta aún no existe (404/405) se devuelve `unavailable: true` y la pantalla lo explica, sin romper.
import { reabRequest } from "./reabApiClient";

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);
const missing = (e) => e?.status === 404 || e?.status === 405;

/**
 * Busca un producto entre las líneas de todos los catálogos (por nombre, código del proveedor o código interno).
 * `valid`: true = solo catálogos vigentes, false = solo vencidos, undefined = todos.
 * → { rows, total, hasNext, unavailable? }
 */
export async function searchCatalogItems(q, { valid, page = 1, pageSize = 50 } = {}) {
  try {
    const res = await reabRequest("GET", "/supplier-offer-items/search", {
      params: { q: q?.trim() || undefined, valid: valid === undefined ? undefined : String(valid), page, pageSize },
    });
    const rows = unwrap(res) ?? [];
    const pg = res?.pagination ?? {};
    return { rows, total: pg.totalItems ?? rows.length, hasNext: !!pg.hasNextPage };
  } catch (e) {
    if (missing(e)) return { rows: [], total: 0, hasNext: false, unavailable: true };
    throw e;
  }
}

/** Marca o desmarca una línea de catálogo como descontinuada por el proveedor. */
export async function setCatalogItemDiscontinued(itemId, discontinued) {
  return unwrap(await reabRequest("PATCH", `/supplier-offer-items/${itemId}`, { body: { discontinued: !!discontinued } }));
}

/**
 * Últimas líneas de las Ofertas APROBADAS del proveedor, por producto (de la más reciente a la más antigua).
 * La forma de la respuesta se normaliza a una lista plana:
 *   { code, name, price, currency, changePct, date, quoteCode, quoteId }
 * → { rows, byCode: Map(code → rows[]), unavailable? }
 */
export async function getSupplierPriceHistory(supplierId, { code, limit = 4 } = {}) {
  if (!supplierId) return { rows: [], byCode: new Map() };
  try {
    const res = await reabRequest("GET", `/suppliers/${supplierId}/price-history`, {
      params: { internal_product_code: code || undefined, limit },
    });
    const rows = flatten(unwrap(res));
    const byCode = new Map();
    for (const r of rows) {
      if (!r.code) continue;
      if (!byCode.has(r.code)) byCode.set(r.code, []);
      byCode.get(r.code).push(r);
    }
    for (const list of byCode.values()) list.sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
    return { rows, byCode };
  } catch (e) {
    if (missing(e)) return { rows: [], byCode: new Map(), unavailable: true };
    throw e;
  }
}

// Acepta una lista de líneas, o una lista de productos con sus líneas dentro (`lines`/`items`/`history`).
function flatten(data) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.products) ? data.products : Array.isArray(data?.items) ? data.items : [];
  const out = [];
  for (const g of list) {
    const inner = g.lines ?? g.items ?? g.history ?? g.prices;
    if (Array.isArray(inner)) inner.forEach(l => out.push(norm({ ...l, internal_product_code: l.internal_product_code ?? g.internal_product_code, product_name: l.product_name ?? g.product_name })));
    else out.push(norm(g));
  }
  return out;
}
function norm(l) {
  return {
    code: l.internal_product_code ?? l.product_code ?? null,
    name: l.product_name ?? l.name ?? "",
    price: l.unit_price != null ? Number(l.unit_price) : null,
    currency: l.currency ?? "",
    changePct: l.change_pct ?? l.variation_pct ?? l.variation ?? l.price_change_pct ?? null,
    date: l.approved_at ?? l.received_date ?? l.date ?? l.created_at ?? null,
    quoteCode: l.quote_code ?? l.supplier_quote_code ?? l.code ?? null,
    quoteId: l.supplier_quote_id ?? l.quote_id ?? null,
  };
}

/**
 * Desactiva un proveedor (no se borra). El motivo es obligatorio.
 * → { ok: true } o { unavailable: true } si el servidor aún no tiene esta forma (usar el PATCH de antes).
 */
export async function deactivateSupplier(id, reason) {
  try {
    await reabRequest("DELETE", `/suppliers/${id}`, { body: { reason: String(reason ?? "").trim() } });
    return { ok: true };
  } catch (e) {
    if (e?.status === 405) return { unavailable: true };
    throw e;
  }
}
