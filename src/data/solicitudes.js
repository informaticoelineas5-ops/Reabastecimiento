// Vocabulario común de las solicitudes (Estándar de sistemas del departamento, 30-nov-2026).
// Mismos nombres, estados y prioridades en todos los sistemas. Las reglas completas están en el Protocolo del Departamento:
// si cambian allí, se cambian aquí y en ningún otro sitio.
import { Inbox, UserCheck, MailCheck, Loader2, PauseCircle, SearchCheck, CheckCircle2 } from "lucide-react";

/** Estados, en orden. `pausa`: el tiempo objetivo no corre mientras la solicitud está así. */
export const ESTADOS = {
  creada:      { label: "Creada",      cls: "bg-muted text-muted-foreground", icon: Inbox,        ayuda: "Enviada; aún no tiene técnico asignado." },
  asignada:    { label: "Asignada",    cls: "bg-info/10 text-info",           icon: UserCheck,    ayuda: "Ya tiene técnico; falta que confirme que la recibió." },
  recibida:    { label: "Recibida",    cls: "bg-info/10 text-info",           icon: MailCheck,    ayuda: "El técnico confirmó que la recibió." },
  en_proceso:  { label: "En proceso",  cls: "bg-primary/10 text-primary",     icon: Loader2,      ayuda: "Se está trabajando en ella." },
  en_espera:   { label: "En espera",   cls: "bg-warning/10 text-warning",     icon: PauseCircle,  ayuda: "Detenida a la espera de algo (por ejemplo, una respuesta tuya). El tiempo objetivo se pausa.", pausa: true },
  en_revision: { label: "En revisión", cls: "bg-urgent/10 text-urgent",       icon: SearchCheck,  ayuda: "Entregada; se comprueba con lo pedido antes de cerrarla." },
  finalizada:  { label: "Finalizada",  cls: "bg-success/10 text-success",     icon: CheckCircle2, ayuda: "Terminada. Te llega un correo para confirmarla o rechazarla; sin respuesta en 72 horas se cierra sola." },
};

const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/[\s-]+/g, "_");
const ALIAS = {   // estados que hoy devuelve el IS, o nombres de columna del tablero, llevados al estándar
  created: "creada", assigned: "asignada", received: "recibida", in_progress: "en_proceso", en_progreso: "en_proceso",
  on_hold: "en_espera", waiting: "en_espera", in_review: "en_revision", review: "en_revision", completed: "finalizada", done: "finalizada", completada: "finalizada",
};

/**
 * Estado estándar de una solicitud. Usa el `status` si ya viene con un nombre del estándar; si no, la columna del tablero;
 * y si el IS aún usa sus tres estados (received / in_progress / completed), «received» sin técnico se muestra como Creada
 * y con técnico como Asignada (el IS todavía no distingue «Recibida»).
 */
export function estadoDe(r) {
  const s = norm(r?.status);
  if (ESTADOS[s]) return s;
  const c = norm(r?.column);
  if (ESTADOS[c]) return c;
  if (ALIAS[c] && ALIAS[c] !== "recibida") return ALIAS[c];
  if (s === "received") return r?.assignees?.length ? "asignada" : "creada";
  return ALIAS[s] ?? "creada";
}

/** Prioridades. `value` es el que entiende el IS (high | medium | low). */
export const PRIORIDADES = [
  { value: "high",   label: "Máxima", objetivo: "24 horas",  ayuda: "Hay trabajo detenido y no hay otra forma de seguir: no se puede entrar, un pedido no avanza, los datos están mal y bloquean una decisión." },
  { value: "medium", label: "Media",  objetivo: "1 semana",  ayuda: "Molesta o retrasa, pero se puede seguir trabajando de otra manera." },
  { value: "low",    label: "Baja",   objetivo: "Según la planificación del equipo", ayuda: "Mejora o ajuste que no frena el trabajo de nadie." },
];
export const prioridadLabel = (v) => PRIORIDADES.find(p => p.value === v)?.label ?? v;

/** Clasificación de la solicitud. Viaja como primera etiqueta (el IS no tiene un campo propio para ella). */
export const CLASIFICACIONES = [
  { value: "error",  label: "Error",  ayuda: "Algo que antes funcionaba, o que debería funcionar, falla o da un resultado incorrecto." },
  { value: "mejora", label: "Mejora", ayuda: "Algo nuevo o un cambio en lo que ya existe: un dato, una pantalla, un informe, un paso del proceso." },
  { value: "acceso", label: "Acceso", ayuda: "Necesitas entrar al sistema, otro rol o ver algo que tu usuario no ve. Los permisos los otorga el jefe del área en el IS." },
  { value: "duda",   label: "Duda",   ayuda: "No sabes cómo hacer algo y el manual no lo resuelve." },
];
export const clasificacionDe = (r) => {
  const l = (r?.labels ?? []).map(x => norm(typeof x === "string" ? x : x?.name));
  return CLASIFICACIONES.find(c => l.includes(c.value)) ?? null;
};
