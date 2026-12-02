/**
 * Unidades por caja (U/C) de los productos, guardadas en el servidor (REAB 1.14: /product-units).
 *
 * Registro: { id, product_code (único), product_id?, unidades_por_caja (> 0) }.
 * Un producto sin registro está «pendiente de capturar». Crear un código repetido responde 409; para corregirlo
 * se usa PATCH /product-units/{id}. Al emparejar una línea de oferta la API ya registra aquí el múltiplo de compra
 * si el producto aún no tenía U/C.
 *
 * Interfaz que usa la pantalla «Productos sin U/C» y la Propuesta de bodegones:
 *   loadUnitsPerBox()                 → Promise<{ [código]: number }>
 *   saveUnitsPerBox(código, uc)       → Promise<void>   (lanza Error con un mensaje apto para el usuario)
 *   localPendingUnitsPerBox(servidor) → los U/C que quedaron solo en este navegador (guardado provisional anterior)
 *   uploadLocalUnitsPerBox(entradas)  → los sube al servidor
 */
import { reabRequest } from "./reabApiClient";
import { fetchPagesParallel } from "./paginate";

const PAGE_SIZE = 200;
const idByCode = new Map();          // código → id del registro (necesario para PATCH)
const LOCAL_KEY = "reab_uc_provisional";   // guardado provisional anterior (solo navegador)

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function loadUnitsPerBox() {
  const getPage = (page) => reabRequest("GET", "/product-units", { params: { page, pageSize: PAGE_SIZE } });
  const first = await getPage(1);
  const rest  = await fetchPagesParallel(first.pagination?.totalPages ?? 1, getPage);
  const out = {};
  for (const res of [first, ...rest]) {
    for (const r of res.data ?? []) {
      const code = String(r.product_code ?? "").trim();
      const uc = Number(r.unidades_por_caja);
      if (!code || !(uc > 0)) continue;
      out[code] = uc;
      if (r.id) idByCode.set(code, r.id);
    }
  }
  return out;
}

const friendly = (err) =>
  new Error(err?.userMessage || "No se pudo guardar el U/C. Inténtalo de nuevo; si el problema continúa, avisa a soporte.");

export async function saveUnitsPerBox(codigo, uc) {
  const patch = (id) => reabRequest("PATCH", `/product-units/${id}`, { body: { unidades_por_caja: uc } });
  try {
    const id = idByCode.get(codigo);
    if (id) { await patch(id); return; }
    const res = await reabRequest("POST", "/product-units", { body: { product_code: codigo, unidades_por_caja: uc } });
    const newId = res?.data?.id;
    if (newId) idByCode.set(codigo, newId);
  } catch (err) {
    // 409 = ya existía un registro de ese código que esta pantalla no conocía: buscarlo y corregirlo
    if (err?.status === 409) {
      try {
        const res = await reabRequest("GET", "/product-units", { params: { product_code: codigo, pageSize: 1, count: "none" } });
        const found = res?.data?.[0];
        if (found?.id) { idByCode.set(codigo, found.id); await patch(found.id); return; }
      } catch (err2) { throw friendly(err2); }
    }
    throw friendly(err);
  }
}

// ── Valores que se guardaron antes solo en este navegador ───────────────────────────────────────────────
function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "{}") || {}; } catch { return {}; }
}

/** [{ codigo, uc }] guardados en este navegador que el servidor aún no tiene. */
export function localPendingUnitsPerBox(serverMap = {}) {
  return Object.entries(readLocal())
    .filter(([codigo, v]) => Number(v?.uc) > 0 && serverMap[codigo] == null)
    .map(([codigo, v]) => ({ codigo, uc: Number(v.uc) }));
}

/** Sube los U/C del navegador al servidor. Devuelve { ok: [...códigos], failed: n }. */
export async function uploadLocalUnitsPerBox(entries) {
  const ok = [];
  let failed = 0;
  for (const { codigo, uc } of entries) {
    try {
      try { await saveUnitsPerBox(codigo, uc); }
      catch { await sleep(5000); await saveUnitsPerBox(codigo, uc); }   // un reintento (límite de escrituras por minuto)
      ok.push(codigo);
    } catch { failed++; }
  }
  if (ok.length) {
    const all = readLocal();
    for (const c of ok) delete all[c];
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); } catch { /* sin almacenamiento: nada que limpiar */ }
  }
  return { ok, failed };
}
