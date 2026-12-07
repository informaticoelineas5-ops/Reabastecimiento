import { tokenStore } from './tokenStore';
import { fetchPagesParallel } from './paginate';
import { reportIncident, esRutaIncidencias } from './incidentReporter';

const REAB_BASE = 'https://apireab.mercadoelineas.com/api/v1';

// REAB API maximum allowed pageSize
const MAX_PAGE_SIZE = 200;

// Entities routed to REAB API instead of Supabase
export const REAB_ENTITIES = new Set([
  'Supplier',
  'SupplierContact',
  'PurchaseOrder',
  'PurchaseOrderItem',
  'SupplierOffer',
  'SupplierOfferItem',
  'SupplierOfferItemMatch',
  'Offer',
  'Product',
  'OfferItemPriceHistory',
  'OfferItemMatch',
  'ImportLog',
  'ReplenishmentProposalItem',
  'InventorySnapshot',
  'Connector',
  'SalesIndex',
]);

const REAB_PATH_MAP = {
  Supplier:                  '/suppliers',
  SupplierContact:           '/supplier-contacts',
  Product:                   '/products',
  PurchaseOrder:             '/purchase-orders',
  PurchaseOrderItem:         '/purchase-order-items',
  SupplierOffer:             '/supplier-offers',
  SupplierOfferItem:         '/supplier-offer-items',
  SupplierOfferItemMatch:    '/supplier-offer-item-matches',
  Offer:                     '/offers',
  OfferItemPriceHistory:     '/offer-item-price-history',
  OfferItemMatch:            '/offer-item-matches',
  ImportLog:                 '/import-logs',
  ReplenishmentProposalItem: '/replenishment-proposals',
  InventorySnapshot:         '/inventory-snapshots',
  Connector:                 '/connectors',
  SalesIndex:                '/sales-index',
};

// Alias de nombres de campo heredados (nombre viejo → nombre real en la API)
const COLUMN_ALIASES = {
  created_date:  'created_at',
  updated_date:  'updated_at',
  row_index:     'row_number',
  contact_date:  'created_at',
};

function resolveColumn(col) {
  return COLUMN_ALIASES[col] ?? col;
}

function parseOrderBy(orderBy) {
  if (!orderBy) return { column: 'created_at', ascending: false };
  const ascending = !orderBy.startsWith('-');
  const raw = ascending ? orderBy : orderBy.slice(1);
  return { column: resolveColumn(raw), ascending };
}

// Add backward-compat aliases so components that read .created_date still work
function normalizeRecord(rec) {
  if (!rec || typeof rec !== 'object') return rec;
  const out = { ...rec };
  if (out.created_at !== undefined && out.created_date === undefined) out.created_date = out.created_at;
  if (out.updated_at !== undefined && out.updated_date === undefined) out.updated_date = out.updated_at;
  return out;
}

function normalizeList(data) {
  if (Array.isArray(data)) return data.map(normalizeRecord);
  return normalizeRecord(data);
}

async function request(method, urlPath, { params, body, headers: extraHeaders } = {}) {
  const token = tokenStore.get();
  const url = new URL(REAB_BASE + urlPath);

  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) url.searchParams.set(String(k), String(v));
    }
  }

  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const doFetch = () => fetch(url.toString(), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let res;
  try { res = await doFetch(); }
  catch (e) {
    // Corte de red puntual (p. ej. el túnel de Cloudflare): las LECTURAS se reintentan una vez. Las escrituras no,
    // porque no se sabe si llegaron al servidor y repetirlas podría duplicar un pedido o una oferta.
    if (method !== 'GET') throw e;
    await new Promise(r => setTimeout(r, 800));
    res = await doFetch();
  }

  // On 401, attempt one token refresh then retry
  if (res.status === 401) {
    const newToken = await reabRefreshToken();
    if (newToken) {
      const retryRes = await fetch(url.toString(), {
        method,
        headers: { 'Content-Type': 'application/json', ...extraHeaders, Authorization: `Bearer ${newToken}` },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (retryRes.ok) return retryRes.json();
    }
    const err = new Error(`REAB API 401 (no token or refresh failed)`);
    err.status = 401;
    throw err;
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`REAB API ${method} ${urlPath} → ${res.status}: ${text}`);
    err.status = res.status;
    try {
      err.body = JSON.parse(text);
      err.code = err.body?.error?.code;
      err.userMessage = err.body?.error?.message;   // mensaje en español del servidor (REAB 1.13: error.message)
      err.details = err.body?.error?.details;
      err.requestId = err.body?.meta?.requestId;
    } catch { /* cuerpo no JSON */ }
    // Fallo del servidor: incidencia automática (no se envía el cuerpo de la respuesta, solo qué falló y dónde)
    if (res.status >= 500 && !esRutaIncidencias(urlPath)) {
      err.incident = reportIncident({ kind: 'api', api: 'reab', status: res.status, method, endpoint: urlPath,
        message: err.code || err.userMessage || `HTTP ${res.status}`, requestId: err.requestId });
    }
    throw err;
  }

  // Respuestas sin cuerpo (p. ej. 204 en un DELETE) no son JSON
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export { request as reabRequest };

// fetch con el Bearer de REAB y un único refresco del token ante un 401 (para PDF y otras respuestas que no son JSON)
export async function reabAuthedFetch(urlPath, init = {}) {
  const call = (token) => fetch(REAB_BASE + urlPath, {
    ...init,
    headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  let res = await call(tokenStore.get());
  if (res.status === 401) {
    const fresh = await reabRefreshToken();
    if (fresh) res = await call(fresh);
  }
  if (res.status >= 500) reportIncident({ kind: 'api', api: 'reab', status: res.status, method: String(init.method || 'GET').toUpperCase(), endpoint: urlPath, message: `HTTP ${res.status}` });
  return res;
}

// Stock actual por (almacén, código) desde la tabla de ofertas: GET /offers?proveedor_in=…&codigo_in=…
// Devuelve Map("<almacén>|<código>" → { existencia, tienda }).
export async function fetchOfferStockByCodes(proveedores, codigos) {
  const out = new Map();
  if (!proveedores.length || !codigos.length) return out;

  const PAGE = 200;
  const chunkSize = Math.max(1, Math.floor(PAGE / proveedores.length));
  const chunks = [];
  for (let i = 0; i < codigos.length; i += chunkSize) chunks.push(codigos.slice(i, i + chunkSize));

  for (let i = 0; i < chunks.length; i += 6) {
    await Promise.all(chunks.slice(i, i + 6).map(async (chunk) => {
      const res = await request('GET', '/offers', {
        params: {
          codigo_in: chunk.join(','),
          proveedor_in: proveedores.join(','),
          fields: 'codigo,proveedor,existencia_fisica,stock_tienda',
          pageSize: PAGE,
          count: 'none',
        },
      });
      for (const o of res.data ?? []) {
        out.set(`${o.proveedor}|${o.codigo}`, { existencia: o.existencia_fisica, tienda: o.stock_tienda });
      }
    }));
  }
  return out;
}

// Producto del maestro de la API por código exacto → { codigo, nombre } | null
export async function fetchReabProductByCode(codigo) {
  const res = await request('GET', '/products', {
    params: { codigo, fields: 'codigo,nombre', pageSize: 1, count: 'none' },
  });
  const p = res.data?.[0];
  return p ? { codigo: String(p.codigo).trim(), nombre: p.nombre ?? '' } : null;
}

// Busca en el maestro de productos (REAB) los códigos que terminan en `suffix` (CodInicial).
export async function fetchReabProductsByCodeSuffix(suffix) {
  const res = await request('GET', '/products', {
    params: { codigo_like: suffix, fields: 'codigo,nombre', pageSize: 100, count: 'none' },
  });
  const found = new Map();
  for (const p of res.data ?? []) {
    const codigo = String(p.codigo ?? '').trim();
    if (codigo.endsWith(suffix) && !found.has(codigo)) found.set(codigo, { codigo, nombre: p.nombre ?? '' });
  }
  return [...found.values()];
}

// Recursos que tienen POST /bulk en la API (el resto no lo tiene)
// (REAB 1.13 añade los de pedidos, ofertas y emparejados: evita chocar con el límite de 120 escrituras/min)
const BULK_PATHS = new Set([
  '/product-aliases', '/bodegon-product-origin', '/purchase-order-items', '/supplier-offer-items',
  '/supplier-offer-item-matches', '/offer-item-matches', '/offer-item-price-history',
]);
const BULK_MAX = 500;
const CREATE_CONCURRENCY = 6;

// El esquema de pedidos es estricto (422 con "Unrecognized keys"): estado y totales los calcula el servidor
// (REAB 1.13: también `approval_status` —heredado, solo lectura— y `created_by` —sale del token—)
const PO_SERVER_FIELDS = ['status', 'approval_status', 'created_by', 'total_amount', 'total_amount_base', 'confirmed_at', 'confirmed_by'];
const PO_ITEM_CREATE_FIELDS = [
  'purchase_order_id', 'offer_item_id', 'internal_offer_id', 'internal_product_code', 'product_name',
  'supplier_product_name', 'unit', 'unit_cost', 'currency', 'min_qty', 'pack_multiple', 'current_stock',
  'suggested_qty', 'final_qty', 'override_reason', 'status', 'supplier_product_code', 'internal_product_id',
  'is_new_product',
];
const omit = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));
const pick = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => keys.includes(k)));

/** Tras cargar las líneas: recalcula totales del pedido y, si se indica, lo pasa al estado dado. */
export async function finalizePurchaseOrder(id, status) {
  await request('POST', `/purchase-orders/${id}/recalculate`);
  if (status && status !== 'borrador') await request('POST', `/purchase-orders/${id}/transition`, { body: { status } });
}

// Reintenta una vez si el servidor pide esperar (429) o está momentáneamente saturado (502/503/504)
export async function requestWithRetry(method, urlPath, opts) {
  try {
    return await request(method, urlPath, opts);
  } catch (err) {
    if ([429, 502, 503, 504].includes(err.status)) {
      await new Promise(r => setTimeout(r, 800));
      return request(method, urlPath, opts);
    }
    throw err;
  }
}

export function createReabEntityAdapter(entityName) {
  const path = REAB_PATH_MAP[entityName];
  if (!path) throw new Error(`Unknown REAB entity: ${entityName}`);

  return {
    async list(orderBy, limit = 1000, offset = 0) {
      const { column, ascending } = parseOrderBy(orderBy);
      const clampedLimit = Math.min(limit, MAX_PAGE_SIZE);
      const sort = { sortBy: column, sortOrder: ascending ? 'asc' : 'desc' };
      // El servidor da como máximo MAX_PAGE_SIZE por página: si se piden más (p. ej. 500 proveedores), se recorren las
      // páginas siguientes hasta llegar al límite o al final. Antes solo se leía la 1.ª y se perdía lo que quedaba
      // detrás en el orden (un proveedor «PRUEBA…» no aparecía en la lista aunque existía).
      if (limit > MAX_PAGE_SIZE && offset === 0) {
        const out = [];
        for (let page = 1; out.length < limit && page <= 50; page++) {
          const res = await request('GET', path, { params: { page, pageSize: MAX_PAGE_SIZE, ...sort } });
          const rows = res.data ?? [];
          out.push(...rows);
          const more = res.pagination?.hasNextPage ?? rows.length === MAX_PAGE_SIZE;
          if (!more || !rows.length) break;
        }
        return normalizeList(out.slice(0, limit));
      }
      const page = Math.floor(offset / Math.max(clampedLimit, 1)) + 1;
      const res = await request('GET', path, { params: { page, pageSize: clampedLimit, ...sort } });
      return normalizeList(res.data ?? []);
    },

    async filter(conditions = {}, orderBy, limit = 1000) {
      const { column, ascending } = parseOrderBy(orderBy);
      const params = { pageSize: Math.min(limit, MAX_PAGE_SIZE), sortBy: column, sortOrder: ascending ? 'asc' : 'desc' };

      for (const [key, value] of Object.entries(conditions)) {
        if (value === null || value === undefined) continue;
        const col = resolveColumn(key);
        if (Array.isArray(value)) params[`${col}_in`] = value.join(',');
        else params[col] = value;
      }

      if (limit <= MAX_PAGE_SIZE) {
        const res = await request('GET', path, { params });
        return normalizeList(res.data ?? []);
      }
      // Igual que list(): recorrer páginas si se piden más registros de los que da una página
      const out = [];
      for (let page = 1; out.length < limit && page <= 50; page++) {
        const res = await request('GET', path, { params: { ...params, page } });
        const rows = res.data ?? [];
        out.push(...rows);
        const more = res.pagination?.hasNextPage ?? rows.length === MAX_PAGE_SIZE;
        if (!more || !rows.length) break;
      }
      return normalizeList(out.slice(0, limit));
    },

    async create(payload) {
      if (path === '/purchase-orders') payload = omit(payload, PO_SERVER_FIELDS);
      else if (path === '/purchase-order-items') payload = pick(payload, PO_ITEM_CREATE_FIELDS);
      const res = await request('POST', path, { body: payload });
      return normalizeRecord(res.data ?? res);
    },

    async update(id, payload) {
      if (path === '/purchase-orders') {
        // El estado (plano, 14 valores, sin `substage`) y los totales no se escriben con PATCH: van por /transition y
        // /recalculate. `approval_status` es heredado y de solo lectura. confirmed_at/confirmed_by los registra el servidor.
        // Cancelar exige `reason` (3-500 caracteres).
        const { status, reason, total_amount, total_amount_base, confirmed_at, confirmed_by, approval_status, substage, ...patch } = payload;
        let res = null;
        if (Object.keys(patch).length) res = await request('PATCH', `${path}/${id}`, { body: patch });
        if (status) res = await request('POST', `${path}/${id}/transition`, { body: status === 'cancelado' ? { status, reason } : { status } });
        else if (total_amount !== undefined || total_amount_base !== undefined) res = await request('POST', `${path}/${id}/recalculate`);
        return normalizeRecord(res?.data?.order ?? res?.data ?? res);
      }
      if (path === '/supplier-offers') {
        // Los contadores (total_rows, valid_rows, invalid_rows) ya no se escriben: el servidor rechaza esas claves (422) y
        // los calcula él con /recalculate. Lo importado ya está guardado, así que un fallo del recálculo no debe romper la importación.
        const { total_rows, valid_rows, invalid_rows, ...patch } = payload;
        let res = null;
        if (Object.keys(patch).length) res = await request('PATCH', `${path}/${id}`, { body: patch });
        if (total_rows !== undefined || valid_rows !== undefined || invalid_rows !== undefined) {
          try { await request('POST', `${path}/${id}/recalculate`); }
          catch (e) { console.warn('[supplier-offers] no se pudo recalcular los totales:', e?.message); }
        }
        return normalizeRecord(res?.data ?? res ?? { id });
      }
      const res = await request('PATCH', `${path}/${id}`, { body: payload });
      return normalizeRecord(res.data ?? res);
    },

    async delete(id) {
      await request('DELETE', `${path}/${id}`);
    },

    async bulkCreate(items) {
      if (!items?.length) return [];
      if (path === '/purchase-order-items') items = items.map(it => pick(it, PO_ITEM_CREATE_FIELDS));
      if (BULK_PATHS.has(path)) {
        // Cuerpo `{ items }`, máximo 500 por petición y todo o nada POR LOTE (cuenta como una sola escritura)
        const created = [];
        for (let i = 0; i < items.length; i += BULK_MAX) {
          const res = await requestWithRetry('POST', `${path}/bulk`, { body: { items: items.slice(i, i + BULK_MAX) } });
          created.push(...normalizeList(res.data ?? []));
        }
        return created;
      }
      // Sin endpoint masivo: una petición por registro, con concurrencia limitada
      const created = new Array(items.length);
      let next = 0, firstError = null;
      const worker = async () => {
        while (next < items.length && !firstError) {
          const i = next++;
          try {
            const res = await requestWithRetry('POST', path, { body: items[i] });
            created[i] = normalizeRecord(res.data ?? res);
          } catch (err) {
            firstError = firstError ?? err;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(CREATE_CONCURRENCY, items.length) }, worker));
      if (firstError) throw firstError;
      return created;
    },

    async bulkUpsert(items) {
      // REAB API doesn't expose bulk-upsert — delegate to bulkCreate
      return this.bulkCreate(items);
    },

    async filterPaginated(conditions = {}, options = {}) {
      const { search, extraFilters = [], orderBy, limit = 50, offset = 0 } = options;
      const { column, ascending } = parseOrderBy(orderBy);
      const page = Math.floor(offset / Math.max(limit, 1)) + 1;

      const params = { page, pageSize: Math.min(limit, MAX_PAGE_SIZE), sortBy: column, sortOrder: ascending ? 'asc' : 'desc' };

      if (search?.text?.trim()) {
        // REAB API uses campo_like syntax; if search covers multiple columns use the first one
        const text = search.text.trim();
        const cols = search.columns ?? [];
        if (cols.length === 1) {
          params[`${resolveColumn(cols[0])}_like`] = text;
        } else if (cols.length > 1) {
          params['q'] = text;
        }
      }

      for (const [key, value] of Object.entries(conditions)) {
        if (value === null || value === undefined) continue;
        const col = resolveColumn(key);
        if (Array.isArray(value)) params[`${col}_in`] = value.join(',');
        else params[col] = value;
      }

      for (const f of extraFilters) {
        const col = resolveColumn(f.column);
        if (f.type === 'gte' || f.type === 'gt')  params[`${col}_min`] = f.value;
        if (f.type === 'lte' || f.type === 'lt')  params[`${col}_max`] = f.value;
      }

      const res = await request('GET', path, { params });
      return {
        data:  normalizeList(res.data ?? []),
        total: res.pagination?.totalItems ?? (res.data?.length ?? 0),
      };
    },

    async selectDistinct(column) {
      // Paginate through all pages and compute distinct client-side
      const col = resolveColumn(column);
      const seen = new Set();
      let page = 1;
      while (true) {
        const res = await request('GET', path, { params: { page, pageSize: MAX_PAGE_SIZE } });
        const batch = res.data ?? [];
        for (const r of batch) {
          const v = r[col];
          if (v !== null && v !== undefined && v !== '') seen.add(v);
        }
        if (!res.pagination?.hasNextPage || !batch.length) break;
        page++;
      }
      return [...seen].sort();
    },
  };
}

// Origen de cada producto de un bodegón: GET /bodegon-product-origin?bodegon_id=1053
// Registro: { bodegon_id, product_code, origin_store_id, origin_type }
export async function fetchBodegonProductOrigins(bodegonId) {
  const getPage = (page) => request('GET', '/bodegon-product-origin', {
    params: { page, pageSize: MAX_PAGE_SIZE, bodegon_id: bodegonId },
  });

  const first = await getPage(1);
  const rest  = await fetchPagesParallel(first.pagination?.totalPages ?? 1, getPage);
  return [first, ...rest].flatMap(res => (res.data ?? []).map(normalizeRecord));
}

// Fetch ALL replenishment proposals across all pages
export async function fetchAllReplenishmentProposals() {
  const all = [];
  let page = 1;
  while (true) {
    const res = await request('GET', '/replenishment-proposals', {
      params: { page, pageSize: MAX_PAGE_SIZE, sortBy: 'created_at', sortOrder: 'desc', count: 'none' },
    });
    const batch = res.data ?? [];
    all.push(...batch.map(normalizeRecord));
    if (!res.pagination?.hasNextPage || !batch.length) break;
    page++;
  }
  return all;
}

// Login helper — call once after Supabase login succeeds
export async function reabLogin(email, password) {
  const res = await fetch(`${REAB_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, systemSlug: 'api-reab' }),
  });
  const text = await res.text().catch(() => '');
  if (!res.ok) {
    console.error('[REAB] login failed', res.status, text);
    throw new Error(`REAB login failed ${res.status}: ${text}`);
  }
  let json;
  try { json = JSON.parse(text); } catch { json = {}; }
  const token = json.data?.token ?? json.data?.tokens?.access_token ?? json.token;
  if (token) { tokenStore.set(token); }
  else console.warn('[REAB] no token found in response', Object.keys(json));
  return token;
}

// Refresh helper — call when a request returns 401
export async function reabRefreshToken() {
  const currentToken = tokenStore.get();
  if (!currentToken) return null;
  try {
    const res = await fetch(`${REAB_BASE}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${currentToken}`,
      },
    });
    if (!res.ok) { tokenStore.clear(); return null; }
    const json = await res.json();
    const token = json.data?.token ?? json.data?.tokens?.access_token;
    if (token) tokenStore.set(token);
    return token;
  } catch {
    return null;
  }
}
