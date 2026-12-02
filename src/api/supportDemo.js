// SERVIDOR SIMULADO de solicitudes de soporte. Solo se usa mientras la API de REAB no tenga /support-requests (404).
// Guarda en este navegador y simula que el equipo toma la solicitud y responde a los ~25 s, para poder ver todo el flujo.
const LS = "reab_demo_support_v1";
const load = () => { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch { return []; } };
const save = (rows) => { try { localStorage.setItem(LS, JSON.stringify(rows)); } catch { /* sin almacenamiento */ } };
const uid = () => (crypto?.randomUUID?.() ?? String(Date.now() + Math.random()));

function tick(r) {   // el «equipo» toma la solicitud y responde
  if (r.status === "received" && Date.now() - new Date(r.createdAt) > 25000) {
    const m = { id: uid(), direction: "outbound", author: "Equipo (ejemplo)", body: "Recibida. La atendemos hoy.", createdAt: new Date().toISOString() };
    return { ...r, status: "in_progress", column: "En progreso", assignees: ["Equipo (ejemplo)"], messages: [...r.messages, m], updatedAt: m.createdAt };
  }
  return r;
}
function all() { const rows = load().map(tick); save(rows); return rows; }
const strip = (r) => ({ ...r, responses: r.messages.filter(m => m.direction === "outbound") });

export async function demoList() { return all().map(strip).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
export async function demoGet(id) { const r = all().find(x => x.id === id); if (!r) { const e = new Error("No existe"); e.status = 404; throw e; } return strip(r); }
export async function demoCreate(b) {
  const now = new Date().toISOString();
  const r = { id: uid(), title: b.title, description: b.description, priority: b.priority, dueDate: b.dueDate || null, labels: b.labels ?? [], links: b.links ?? [], color: b.color ?? null,
    status: "received", column: "Recibidas", assignees: [], subtasksTotal: (b.subtasks ?? []).length, subtasksDone: 0, messages: [], createdAt: now, updatedAt: now };
  save([r, ...load()]); return strip(r);
}
export async function demoMessage(id, body) {
  const rows = all(); const i = rows.findIndex(x => x.id === id); if (i < 0) { const e = new Error("No existe"); e.status = 404; throw e; }
  const m = { id: uid(), direction: "inbound", author: "Tú", body, createdAt: new Date().toISOString() };
  rows[i] = { ...rows[i], messages: [...rows[i].messages, m], updatedAt: m.createdAt }; save(rows); return m;
}
