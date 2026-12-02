// Campos que la interfaz ya maneja pero que el backend todavía no admite (la API de REAB rechaza con 422
// «Unrecognized keys» los campos desconocidos). Se intenta guardarlos en el servidor; si lo rechaza, se guardan en este
// navegador y se muestran mezclados con el registro. En cuanto el backend los acepte, el siguiente guardado los sube solo
// y se borra la copia local. PROVISIONAL: es un puente, no la fuente de verdad (ver PEDIDO_BACKEND_PROCESO_COMERCIALES.md).
const LS = "reab_pending_fields_v1";

const read = () => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch { return {}; } };
const write = (m) => { try { localStorage.setItem(LS, JSON.stringify(m)); } catch { /* sin almacenamiento */ } };

export const pendingOf = (entity, id) => (id ? read()[entity]?.[id] ?? {} : {});

function setPending(entity, id, fields) {
  if (!id) return;
  const m = read();
  const cur = { ...(m[entity]?.[id] ?? {}) };
  for (const [k, v] of Object.entries(fields)) { if (v == null || v === "") delete cur[k]; else cur[k] = v; }
  m[entity] = { ...(m[entity] ?? {}) };
  if (Object.keys(cur).length) m[entity][id] = cur; else delete m[entity][id];
  write(m);
}

/** Registro del servidor + campos pendientes; lo que trae el servidor (no vacío) manda. */
export function mergePending(entity, rec) {
  if (!rec?.id) return rec;
  const p = pendingOf(entity, rec.id);
  if (!Object.keys(p).length) return rec;
  const out = { ...p };
  for (const [k, v] of Object.entries(rec)) if (v != null && v !== "") out[k] = v;
  return { ...rec, ...out };
}

const esCampoDesconocido = (err) =>
  err?.status === 422 && /unrecognized|unknown|additional|no se reconoce/i.test(`${err.message} ${JSON.stringify(err.details ?? "")}`);

/**
 * Guarda `base` + `optional`. Si el servidor rechaza los opcionales por desconocidos, guarda solo `base` y deja los
 * opcionales en este navegador. `save(payload)` es la llamada de crear o actualizar. Devuelve el registro guardado.
 */
export async function saveWithPending({ entity, id, save, base, optional }) {
  const opt = Object.fromEntries(Object.entries(optional).filter(([, v]) => v !== undefined));
  try {
    const saved = await save({ ...base, ...opt });
    setPending(entity, saved?.id ?? id, Object.fromEntries(Object.keys(opt).map(k => [k, null])));   // el servidor ya los tiene
    return saved;
  } catch (err) {
    if (!esCampoDesconocido(err)) throw err;
    const saved = Object.keys(base).length ? await save(base) : null;
    setPending(entity, saved?.id ?? id, opt);
    return saved;
  }
}
