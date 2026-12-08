// Incidencias por operación (/operation-incidents, contrato §6): base de la clasificación del proveedor «por incidencias».
// Si el servidor aún no tiene el recurso (404) se guardan en este navegador y se avisa con `demo: true`.
import { reabRequest } from "./reabApiClient";

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);
const LS = "reab_demo_incidents_v1";
const read = () => { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch { return []; } };
const write = (v) => { try { localStorage.setItem(LS, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };

export const INCIDENT_TYPES = [
  { value: "calidad", label: "Calidad", example: "12 sacos de arroz llegaron húmedos y con moho" },
  { value: "cantidad", label: "Cantidad (faltante o sobrante)", example: "llegaron 450 cajas de aceite de las 480 de la factura" },
  { value: "retraso", label: "Retraso", example: "el barco salió 15 días después de la fecha acordada" },
  { value: "documentos", label: "Documentos", example: "el BL llegó con el nombre del consignatario equivocado" },
  { value: "otro", label: "Otro", example: "el proveedor cambió la marca sin avisar" },
];
export const incidentExample = (v) => INCIDENT_TYPES.find(t => t.value === v)?.example ?? null;
export const incidentTypeLabel = (v) => INCIDENT_TYPES.find(t => t.value === v)?.label ?? v;

let mode = null;
async function isDemo() {
  if (mode) return mode === "demo";
  try { await reabRequest("GET", "/operation-incidents", { params: { pageSize: 1, count: "none" } }); mode = "server"; }
  catch (e) { mode = e?.status === 404 ? "demo" : "server"; }
  return mode === "demo";
}

export async function listIncidents({ operation_id, supplier_id } = {}) {
  if (await isDemo() || String(operation_id).startsWith("demo-")) {
    const rows = read().filter(i => (!operation_id || i.operation_id === operation_id) && (!supplier_id || i.supplier_id === supplier_id));
    return { rows: rows.sort((a, b) => String(b.date).localeCompare(String(a.date))), demo: true };
  }
  const res = await reabRequest("GET", "/operation-incidents", { params: { pageSize: 500, count: "none", operation_id, supplier_id, sortBy: "date", sortOrder: "desc" } });
  return { rows: unwrap(res) ?? [], demo: false };
}

export async function createIncident(body, user) {
  const clean = { operation_id: body.operation_id, supplier_id: body.supplier_id ?? null, date: body.date, type: body.type, description: String(body.description ?? "").trim() };
  if (!clean.description) { const e = new Error("Describe la incidencia."); e.status = 422; throw e; }
  if (await isDemo() || String(body.operation_id).startsWith("demo-")) {
    const row = { id: `inc-${Date.now().toString(36)}`, ...clean, supplier_name: body.supplier_name ?? null, created_by: user?.full_name || user?.email || "Tú", created_at: new Date().toISOString() };
    write([...read(), row]);
    return row;
  }
  return unwrap(await reabRequest("POST", "/operation-incidents", { body: clean }));
}

export async function deleteIncident(id) {
  if (await isDemo() || String(id).startsWith("inc-")) { write(read().filter(i => i.id !== id)); return true; }
  return reabRequest("DELETE", `/operation-incidents/${id}`);
}
