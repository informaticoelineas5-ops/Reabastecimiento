// Cliente de solicitudes de soporte al equipo de Elineas (tablero de tareas del Identity Server). Ver CONTRATO_FRONT_SOLICITUDES.md.
// Tres vías, en este orden, decididas una vez por sesión de la página:
//   "reab" → /support-requests de la API de REAB (intermediario del backend: sirve a todos los roles). Es la definitiva.
//   "is"   → los endpoints reales del Identity Server con el JWT del propio usuario. Solo responde si es admin del sistema api-reab.
//   "demo" → datos de ejemplo en este navegador (supportDemo.js), con el motivo para avisar en pantalla.
import { reabRequest } from "./reabApiClient";
import { tokenStore } from "./tokenStore";
import { apiAuthRefreshToken } from "./apiAuthClient";
import * as demo from "./supportDemo";

const IS_BASE = "https://apiauth.mercadoelineas.com/api/tasks/systems/api-reab";
const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);

async function isFetch(method, path = "", body, extraHeaders) {
  const call = (token) => fetch(IS_BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...extraHeaders, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let res = await call(tokenStore.get());
  if (res.status === 401) { const t = await apiAuthRefreshToken(); if (t) res = await call(t); }
  const text = await res.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch { /* no JSON */ }
  if (!res.ok) {
    const e = new Error((typeof json?.error === "string" ? json.error : json?.error?.message) || `Identity ${method} → ${res.status}`);
    e.status = res.status; throw e;
  }
  return json;
}

let probe = null;   // { mode: "reab"|"is"|"demo", reason?: "missing"|"forbidden" }
async function getMode() {
  if (probe) return probe;
  try { await reabRequest("GET", "/support-requests", { params: { pageSize: 1 } }); return (probe = { mode: "reab" }); }
  catch (e) { if (e?.status && e.status !== 404) return (probe = { mode: "reab" }); }   // otro error: el recurso existe
  try { await isFetch("GET", "/requests"); return (probe = { mode: "is" }); }
  catch (e) { return (probe = { mode: "demo", reason: e?.status === 403 ? "forbidden" : "missing" }); }
}
const demoInfo = (p) => ({ demo: true, demoReason: p.reason });

const toRequest = (t) => ({   // la respuesta de crear trae `task`; se lleva a la forma de la lista
  status: "received", column: null, assignees: [], messages: [], responses: [], subtasksTotal: 0, subtasksDone: 0, ...t,
});

export async function listSupportRequests() {
  const p = await getMode();
  if (p.mode === "demo") return { rows: await demo.demoList(), ...demoInfo(p) };
  if (p.mode === "is") {
    const j = await isFetch("GET", "/requests");
    const rows = j?.requests ?? j?.data ?? (Array.isArray(j) ? j : []);
    return { rows, demo: false };
  }
  return { rows: unwrap(await reabRequest("GET", "/support-requests", { params: { pageSize: 200 } })) ?? [], demo: false };
}
export async function getSupportRequest(id) {
  const p = await getMode();
  if (p.mode === "demo") return { data: await demo.demoGet(id), ...demoInfo(p) };
  if (p.mode === "is") { const j = await isFetch("GET", `/requests/${id}`); return { data: j?.request ?? j, demo: false }; }
  return { data: unwrap(await reabRequest("GET", `/support-requests/${id}`)), demo: false };
}
/** { title, description, priority: high|medium|low, dueDate?, labels?, links?, color?, subtasks? } */
export async function createSupportRequest(body) {
  const p = await getMode();
  if (p.mode === "demo") return { data: await demo.demoCreate(body), ...demoInfo(p) };
  if (p.mode === "is") { const j = await isFetch("POST", "", body); return { data: toRequest(j?.task ?? j), demo: false }; }
  return { data: unwrap(await reabRequest("POST", "/support-requests", { body })), demo: false };
}
/** Mensaje al equipo (≤ 2000). `clientMessageId` evita duplicados al reintentar (Idempotency-Key). */
export async function sendSupportMessage(id, text, clientMessageId) {
  const p = await getMode();
  if (p.mode === "demo") return { data: await demo.demoMessage(id, text), ...demoInfo(p) };
  if (p.mode === "is") { const j = await isFetch("POST", `/requests/${id}/messages`, { body: text }, { "Idempotency-Key": clientMessageId }); return { data: j?.event ?? j, demo: false }; }
  return { data: unwrap(await reabRequest("POST", `/support-requests/${id}/messages`, { body: { body: text, client_message_id: clientMessageId } })), demo: false };
}
