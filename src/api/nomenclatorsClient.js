// «Validación de Datos» (contrato BACKEND_4_VALIDACION_DATOS.md): GET/POST /nomenclators, PATCH /nomenclators/{id}.
// Si el servidor aún no tiene el recurso (404) se guarda en este navegador, partiendo de las listas del código.
import { reabRequest } from "./reabApiClient";
import { defaultNomenclatorRows } from "@/data/nomenclators";

const LS = "reab_demo_nomenclators_v1";
const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);
let mode = null;

const read = () => { try { const v = JSON.parse(localStorage.getItem(LS) || "null"); return Array.isArray(v) ? v : null; } catch { return null; } };
const write = (rows) => { try { localStorage.setItem(LS, JSON.stringify(rows)); } catch { /* sin almacenamiento: queda en memoria */ } };
let memory = null;
const demoRows = () => {
  const saved = memory ?? read();
  if (saved) return saved;
  memory = defaultNomenclatorRows();
  return memory;
};
const saveDemo = (rows) => { memory = rows; write(rows); };
const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ");

const err = (msg, status = 422) => { const e = new Error(msg); e.status = status; return e; };

/** Todas las filas (activas e inactivas). `canEdit`: lo dice el servidor (meta.can_edit); null = que decida el rol. */
export async function listNomenclators() {
  if (mode !== "demo") {
    try {
      const res = await reabRequest("GET", "/nomenclators", { params: { include_inactive: true, pageSize: 5000, count: "none" } });
      mode = "server";
      return { rows: unwrap(res) ?? [], canEdit: res?.meta?.can_edit ?? null, demo: false };
    } catch (e) { if (e?.status !== 404) throw e; mode = "demo"; }
  }
  return { rows: demoRows(), canEdit: null, demo: true };
}

export async function createNomenclator({ list_key, value, extra = null, sort_order }) {
  const v = norm(value);
  if (!v) throw err("Escribe el valor.");
  if (mode === "demo") {
    const rows = demoRows();
    if (rows.some(r => r.list_key === list_key && r.value.toLowerCase() === v.toLowerCase())) throw err(`«${v}» ya está en la lista.`, 409);
    const max = Math.max(0, ...rows.filter(r => r.list_key === list_key).map(r => r.sort_order ?? 0));
    const row = { id: `loc-${Date.now().toString(36)}`, list_key, value: v, sort_order: sort_order ?? max + 10, is_active: true, extra };
    saveDemo([...rows, row]);
    return row;
  }
  return unwrap(await reabRequest("POST", "/nomenclators", { body: { list_key, value: v, extra, ...(sort_order != null ? { sort_order } : {}) } }));
}

/** Solo is_active, sort_order y extra. El texto no se cambia (los registros guardan ese texto). */
export async function updateNomenclator(id, patch) {
  const body = Object.fromEntries(Object.entries(patch).filter(([k]) => ["is_active", "sort_order", "extra"].includes(k)));
  if (mode === "demo") {
    const rows = demoRows().map(r => (r.id === id ? { ...r, ...body } : r));
    saveDemo(rows);
    return rows.find(r => r.id === id);
  }
  return unwrap(await reabRequest("PATCH", `/nomenclators/${id}`, { body }));
}
