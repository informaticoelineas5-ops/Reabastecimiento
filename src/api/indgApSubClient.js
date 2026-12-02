// Productos + existencias + índices de ventas + estado de anuncio, todo en una sola consulta:
// reporte `indg_ap_sub` de la API de Elineas (vista materializada mv_producto_almacen_completo).
// Sustituye a tres llamadas separadas por almacén: ap-latest (productos), rdp-ind-general-* (índices)
// y ap-global-v2 (estado de anuncio). Los índices son los del producto (idTienda) y los refresca el DBA:
// `updatedAt` de cada fila dice cuándo.
import { elineasTokenStore, normalizeApProduct } from './elineasApiClient';
import { tokenStore } from './tokenStore';
import { fetchPagesParallel } from './paginate';
import { extractAlmacenKey, parseIndexRows, parseVm } from './salesIndicesClient';

const ELINEAS_BASE = 'https://api.mercadoelineas.com/api';
const PAGE_SIZE    = 500;   // tope del reporte

// Columnas por las que el reporte permite filtrar; cualquier otra daría 400
const FILTER_COLS = new Set([
  'almacenKey', 'almacenNombre', 'id', 'codigo', 'codigoPyme', 'idOnline', 'nombre', 'clasificacion',
  'categoriaOnline', 'categoriaAlmacen', 'proveedor', 'suministrador', 'marca', 'estadoAnuncio', 'idTienda',
]);
// Nombres que usa la app → columnas del reporte
const COL_MAP = {
  categoria_online:  'categoriaOnline',
  id_online:         'idOnline',
  reserved_qty:      'cantidadSalidas',
  existencia_fisica: 'cantidad',
};

async function indgRequest(params) {
  const token = elineasTokenStore.get() ?? tokenStore.get();
  const url = new URL(`${ELINEAS_BASE}/reports/indg_ap_sub`);
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) v.forEach(item => url.searchParams.append(k, String(item)));
    else url.searchParams.set(k, String(v));
  }
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`indg_ap_sub ${res.status}: ${text}`);
  }
  return res.json();
}

const numOrNull = (v) => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

// Fila del reporte → producto con los mismos nombres que antes daba ap-latest
function rowToProduct(r, almacenSel) {
  return {
    ...normalizeApProduct({ ...r, warehouseKey: r.almacenKey, warehouseName: r.almacenNombre, idTkc: r.id }),
    almacenSel: almacenSel ?? r.proveedor ?? null,
    // Origen del producto que ya entrega el reporte (almacén de origen, su existencia física y su stock en tienda)
    origenStoreId: r.origenStoreId != null && String(r.origenStoreId).trim() !== '' ? String(r.origenStoreId).trim() : null,
    origenTipo: r.origenTipo ?? null,
    origenExistenciaFisica: numOrNull(r.origenExistenciaFisica),
    origenStockTienda: numOrNull(r.origenStockTienda),
  };
}

const productKey = (p) => String(p.id_online ?? p.codigo ?? p.idTkc ?? '');

/** Claves de almacén (1000, 1053…) a partir de los nombres que guarda la app. */
export function almacenKeysOf(almacenes) {
  return [...new Set([].concat(almacenes ?? []).map(extractAlmacenKey).filter(Boolean))];
}

// ── Caché de filas por almacén ────────────────────────────────────────────────
// Las filas de cada almacén se guardan completas y por separado. Si el usuario cambia su combinación de almacenes
// (quita uno, añade otro), solo se descarga lo que no se tenía; lo demás sale de aquí al instante.
const ROWS_TTL = 10 * 60 * 1000;
const rowsCache = new Map();   // almacenKey → { t, rows }

export function clearIndgRowsCache(almacenes) {
  if (!almacenes) { rowsCache.clear(); return; }
  almacenKeysOf(almacenes).forEach(k => rowsCache.delete(k));
}

/**
 * Filas de los almacenes pedidos (por clave), reutilizando la caché y descargando solo las que faltan.
 * onRows recibe cada tanda de filas; onStep se llama al terminar cada tanda. Devuelve Map<almacenKey, filas[]>.
 */
async function loadRowsForKeys(keys, { onRows, onStep } = {}) {
  const out = new Map();
  const missing = [];
  for (const k of keys) {
    const c = rowsCache.get(k);
    if (c && Date.now() - c.t < ROWS_TTL) { out.set(k, c.rows); onRows?.(c.rows); }
    else missing.push(k);
  }
  if (out.size) onStep?.();
  if (!missing.length) return out;

  const fetched = new Map(missing.map(k => [k, []]));
  const keep = (rows) => { for (const r of rows) fetched.get(String(r.almacenKey))?.push(r); onRows?.(rows); };
  const params = (page, withTotal) => ({ page, pageSize: PAGE_SIZE, withTotal: withTotal ? 'true' : 'false', filter: `almacenKey:${missing.join(' , ')}` });

  const first = await indgRequest(params(1, true));
  keep(first.data ?? []);
  onStep?.();
  const rest = await fetchPagesParallel(first.pagination?.totalPages ?? 1, (p) => indgRequest(params(p, false)));
  for (const res of rest) keep(res.data ?? []);
  if (rest.length) onStep?.();

  const now = Date.now();
  for (const [k, rows] of fetched) { rowsCache.set(k, { t: now, rows }); out.set(k, rows); }
  return out;
}

/** Filas crudas de los almacenes (para el Catálogo): { Map<almacenKey, filas[]> }, con caché por almacén. */
export async function fetchIndgRowsForAlmacenes(almacenes) {
  const keys = almacenKeysOf(almacenes);
  if (!keys.length) return new Map();
  return loadRowsForKeys(keys);
}

/** Convierte filas del reporte en productos del Catálogo (descarta los sin Id) con sus índices. */
export { rowsToProducts };

/**
 * Todo lo de uno o varios almacenes, página a página (onChunk recibe lo acumulado tras cada tanda).
 * Devuelve { products: Map<idOnline, producto>, salesMap: Map<idTienda, índices>, apMap: Map<idTienda, estado> }.
 */
export async function fetchIndgForAlmacenes(almacenes, onChunk) {
  const empty = () => ({ products: new Map(), salesMap: new Map(), apMap: new Map() });
  if (!almacenes?.length) { const e = empty(); onChunk?.(e); return e; }
  const keys = almacenKeysOf(almacenes);
  if (!keys.length) throw new Error(`No se pudo identificar el código del almacén: ${almacenes.join(', ')}`);
  const nameByKey = new Map(almacenes.map(a => [extractAlmacenKey(a), a]).filter(([k]) => k));

  const out = empty();
  const absorb = (rows) => {
    parseIndexRows(rows).forEach((v, k) => out.salesMap.set(k, v));
    for (const r of rows) {
      // Los productos sin Id (idOnline) no entran al análisis de reabastecimiento
      if (r.idOnline == null || String(r.idOnline).trim() === "") continue;
      const p = rowToProduct(r, nameByKey.get(String(r.almacenKey)));
      const key = productKey(p);
      if (!key) continue;
      const entry = out.salesMap.get(String(r.idTienda ?? ''));
      out.products.set(key, entry ? { ...p, indices: entry } : p);
      const tid = r.idTienda ?? r.idOnline;
      if (tid != null && (r.estadoAnuncio || !out.apMap.has(String(tid)))) out.apMap.set(String(tid), r.estadoAnuncio ?? null);
    }
  };
  const snapshot = () => ({ products: new Map(out.products), salesMap: new Map(out.salesMap), apMap: new Map(out.apMap) });

  // Solo se descargan los almacenes que no están ya en la caché por almacén
  await loadRowsForKeys(keys, { onRows: absorb, onStep: () => onChunk?.(snapshot()) });
  return snapshot();
}

// Condiciones y orden del Catálogo → parámetros del reporte
function buildParams(conditions = {}, options = {}) {
  const { search, orderBy } = options;
  const filters = [];
  for (const [key, value] of Object.entries(conditions)) {
    if (value === null || value === undefined || value === '') continue;
    if (key === 'proveedor') {
      const keys = almacenKeysOf(value);
      if (!keys.length) throw new Error(`No se pudo identificar el código del almacén: ${[].concat(value).join(', ')}`);
      filters.push(`almacenKey:${keys.join(' , ')}`);
      continue;
    }
    const col = COL_MAP[key] ?? key;
    if (!FILTER_COLS.has(col)) continue;   // p. ej. revision, usa_catalogo: este reporte no las tiene
    [].concat(value).forEach(v => filters.push(`${col}:${v}`));
  }
  const params = {};
  if (filters.length) params.filter = filters;
  const text = typeof search === 'string' ? search.trim() : search?.text?.trim();
  if (text) params.search = text;
  if (orderBy) {
    const asc = !orderBy.startsWith('-');
    const raw = asc ? orderBy : orderBy.slice(1);
    params.sortBy  = COL_MAP[raw] ?? raw;
    params.sortDir = asc ? 'asc' : 'desc';
  }
  return params;
}

function rowsToProducts(rows) {
  const idx = parseIndexRows(rows);
  return rows.filter(r => r.idOnline != null && String(r.idOnline).trim() !== "").map(r => {
    const p = rowToProduct(r);
    const entry = idx.get(String(r.idTienda ?? ''));
    return entry ? { ...p, indices: entry } : p;
  });
}

/** Una página del Catálogo: { data, total }. Cada producto ya trae `indices` y `estadoAnuncio`. */
export async function fetchIndgPaginated(conditions = {}, options = {}) {
  const { limit = 50, offset = 0 } = options;
  const res = await indgRequest({
    ...buildParams(conditions, options),
    page: Math.floor(offset / Math.max(limit, 1)) + 1,
    pageSize: Math.min(limit, PAGE_SIZE),
    withTotal: 'true',
  });
  return { data: rowsToProducts(res.data ?? []), total: res.pagination?.totalItems ?? 0 };
}

/** Todas las páginas de unas condiciones (para los filtros que solo se pueden aplicar en el navegador). */
export async function fetchIndgAll(conditions = {}, options = {}) {
  const params = buildParams(conditions, options);
  const first = await indgRequest({ ...params, page: 1, pageSize: PAGE_SIZE, withTotal: 'true' });
  const rows = [...(first.data ?? [])];
  const rest = await fetchPagesParallel(first.pagination?.totalPages ?? 1, (p) => indgRequest({ ...params, page: p, pageSize: PAGE_SIZE, withTotal: 'false' }));
  for (const res of rest) rows.push(...(res.data ?? []));
  return rowsToProducts(rows);
}

/** Ventas por mes (campos vm*) solo de los productos pedidos: Map<idTienda, vm>. Una consulta por tandas de 40 ids; ignora fallos. */
export async function fetchVmByIdTiendas(ids) {
  const list = [...new Set((ids ?? []).map(String).filter(Boolean))];
  const out = new Map();
  const tandas = [];
  for (let i = 0; i < list.length; i += 40) tandas.push(list.slice(i, i + 40));
  await Promise.all(tandas.map(async (t) => {
    try {
      const res = await indgRequest({ filter: `idTienda:${t.join(' , ')}`, page: 1, pageSize: PAGE_SIZE, withTotal: 'false' });
      for (const r of res.data ?? []) {
        const vm = parseVm(r);
        const k = String(r.idTienda ?? '');
        if (vm && k && !out.has(k)) out.set(k, vm);
      }
    } catch { /* sin datos de ventas por mes */ }
  }));
  return out;
}

/**
 * Existencia de UNOS PRODUCTOS en UN almacén (p. ej. el almacén de origen de un bodegón), sin bajar el catálogo completo:
 * indg_ap_sub con filter=almacenKey:<key> Y filter=codigo:<a,b,c…> (columnas distintas = Y; varios valores de una misma
 * columna van separados por coma y una coma literal se escribe «\,»). Se pide en tandas y varias a la vez.
 * Devuelve Map(código → { cantidad, cantidadSalidas, subTienda, subExistenciaFisica, subReserva }) (números o null).
 * Solo se aceptan filas del almacén y los códigos pedidos, por si el servidor ignorara algún filtro.
 */
export async function fetchIndgStockByCodes(almacenKey, codigos, { batch = 80, concurrency = 5 } = {}) {
  const out = new Map();
  const key = String(almacenKey ?? '').trim();
  const lista = [...new Set((codigos ?? []).map(c => String(c ?? '').trim()).filter(Boolean))];
  if (!key || !lista.length) return out;
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  const esc = (c) => c.replace(/\\/g, '\\\\').replace(/,/g, '\\,');

  const tandas = [];
  for (let i = 0; i < lista.length; i += batch) tandas.push(lista.slice(i, i + batch));
  let siguiente = 0;
  const worker = async () => {
    while (siguiente < tandas.length) {
      const codes = tandas[siguiente++];
      const pedidos = new Set(codes);
      for (let page = 1; ; page++) {
        const res = await indgRequest({
          filter: [`almacenKey:${key}`, `codigo:${codes.map(esc).join(',')}`],
          page, pageSize: PAGE_SIZE, withTotal: 'false',
        });
        for (const r of res.data ?? []) {
          const cod = String(r.codigo ?? '').trim();
          if (!pedidos.has(cod) || String(r.almacenKey ?? '').trim() !== key) continue;
          if (out.has(cod)) continue;   // una fila por producto y almacén; si hubiera repetidas, vale la primera
          out.set(cod, {
            cantidad: num(r.cantidad), cantidadSalidas: num(r.cantidadSalidas),
            subTienda: num(r.subTienda), subExistenciaFisica: num(r.subExistenciaFisica), subReserva: num(r.subReserva),
          });
        }
        const hayMas = res.pagination?.hasNextPage ?? ((res.data?.length ?? 0) >= PAGE_SIZE);
        if (!hayMas || !(res.data?.length)) break;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, tandas.length) }, worker));
  return out;
}

/** Productos (con su almacén) solo de los idTienda pedidos: Map<idTienda, producto>, la primera fila de cada uno. Ignora fallos. */
export async function fetchIndgProductsByIdTiendas(ids) {
  const list = [...new Set((ids ?? []).map(String).filter(Boolean))];
  const out = new Map();
  const tandas = [];
  for (let i = 0; i < list.length; i += 40) tandas.push(list.slice(i, i + 40));
  await Promise.all(tandas.map(async (t) => {
    try {
      const res = await indgRequest({ filter: `idTienda:${t.join(' , ')}`, page: 1, pageSize: PAGE_SIZE, withTotal: 'false' });
      for (const r of res.data ?? []) {
        const k = String(r.idTienda ?? '');
        if (k && !out.has(k)) out.set(k, rowToProduct(r));
      }
    } catch { /* sin datos del producto */ }
  }));
  return out;
}

// ── Existencia y ventas de un producto en TODOS los almacenes ─────────────────────────────────────────────────────────
// El mismo producto (mismo código) tiene un Id Tienda distinto en cada almacén; el reporte trae una fila por producto y almacén,
// con su existencia, su reserva, sus índices de venta y sus ventas por mes. Filtrar por código da todos los almacenes de golpe.
const BD_TTL = 5 * 60 * 1000;
const bdCache = new Map();   // código → { t, rows }

const sumNull = (a, b) => (a == null ? b : b == null ? a : a + b);

/**
 * Desglose por almacén de UNOS PRODUCTOS: Map(código → [{ almacenKey, almacenNombre, idTienda, existencia, reserva, tienda, vm, indices }]).
 * Si un producto tiene dos filas en el mismo almacén se suman. Un código sin filas queda con lista vacía. Los fallos se propagan.
 */
export async function fetchIndgBreakdownByCodes(codigos, { batch = 40, concurrency = 4 } = {}) {
  const lista = [...new Set((codigos ?? []).map(c => String(c ?? '').trim()).filter(Boolean))];
  const out = new Map();
  const faltan = [];
  for (const c of lista) {
    const hit = bdCache.get(c);
    if (hit && Date.now() - hit.t < BD_TTL) out.set(c, hit.rows); else faltan.push(c);
  }
  if (!faltan.length) return out;
  const esc = (c) => c.replace(/\\/g, '\\\\').replace(/,/g, '\\,');
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

  const tandas = [];
  for (let i = 0; i < faltan.length; i += batch) tandas.push(faltan.slice(i, i + batch));
  let siguiente = 0;
  const worker = async () => {
    while (siguiente < tandas.length) {
      const codes = tandas[siguiente++];
      const pedidos = new Set(codes);
      const porCodigo = new Map(codes.map(c => [c, new Map()]));   // código → Map(almacenKey → fila)
      for (let page = 1; ; page++) {
        const res = await indgRequest({ filter: `codigo:${codes.map(esc).join(',')}`, page, pageSize: PAGE_SIZE, withTotal: 'false' });
        for (const r of res.data ?? []) {
          const cod = String(r.codigo ?? '').trim();
          if (!pedidos.has(cod)) continue;
          const ak = String(r.almacenKey ?? '').trim();
          if (!ak) continue;
          const tid = String(r.idTienda ?? r.idOnline ?? '');
          const mapa = porCodigo.get(cod);
          const fila = { almacenKey: ak, almacenNombre: r.almacenNombre ?? ak, idTienda: tid, existencia: num(r.cantidad), reserva: num(r.cantidadSalidas), tienda: num(r.subTienda),
            vm: parseVm(r), indices: tid ? (parseIndexRows([r]).get(tid) ?? null) : null };
          const previa = mapa.get(ak);
          if (!previa) mapa.set(ak, fila);
          else if (previa.idTienda !== tid) mapa.set(ak, { ...previa, existencia: sumNull(previa.existencia, fila.existencia), reserva: sumNull(previa.reserva, fila.reserva), tienda: sumNull(previa.tienda, fila.tienda) });
        }
        const hayMas = res.pagination?.hasNextPage ?? ((res.data?.length ?? 0) >= PAGE_SIZE);
        if (!hayMas || !(res.data?.length)) break;
      }
      const t = Date.now();
      for (const [cod, mapa] of porCodigo) { const rows = [...mapa.values()]; bdCache.set(cod, { t, rows }); out.set(cod, rows); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, tandas.length) }, worker));
  return out;
}
