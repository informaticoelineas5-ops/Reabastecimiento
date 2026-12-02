// Flujo de la OFERTA del proveedor (/supplier-quotes). Reglas de BACKEND_2_CAMBIOS_REDISENO_COMPRAS.md §3.3.
// El servidor es quien manda; aquí solo se usan para saber qué botones mostrar y, con el servidor simulado, para validar.

export const QUOTE_STATUS = {
  en_proceso:                    { label: "En proceso",                    tone: "info" },
  pendiente_propuesta_comercial: { label: "Pendiente propuesta comercial", tone: "warning" },
  pendiente_ic:                  { label: "Pendiente IC",                  tone: "warning" },
  pendiente_me:                  { label: "Pendiente M/E",                 tone: "warning" },
  aprobado:                      { label: "Aprobada",                      tone: "success" },
  rechazado_ic:                  { label: "Rechazada por IC",              tone: "destructive" },
  rechazado_me:                  { label: "Rechazada por M/E",             tone: "destructive" },
  concurrencia:                  { label: "Concurrencia",                  tone: "info" },
  no_prioridad:                  { label: "No prioridad",                  tone: "neutral" },
  desestimado:                   { label: "Desestimada",                   tone: "neutral" },
};
export const quoteStatusLabel = (s) => QUOTE_STATUS[s]?.label ?? s ?? "—";

// Camino principal (para la barra de pasos)
export const QUOTE_MAIN_STEPS = ["en_proceso", "pendiente_propuesta_comercial", "pendiente_ic", "pendiente_me", "aprobado"];

// Transiciones permitidas. `role`: comercial | analista | revisor. `reason`: motivo obligatorio. `kind` decide el estilo del botón.
export const QUOTE_TRANSITIONS = [
  { from: ["en_proceso"],                    to: "pendiente_propuesta_comercial", role: "comercial", label: "Pasar a propuesta comercial", kind: "advance" },
  { from: ["pendiente_propuesta_comercial"], to: "pendiente_ic",                  role: "comercial", label: "Enviar a IC",                 kind: "advance" },
  { from: ["pendiente_ic"],                  to: "pendiente_me",                  role: "analista",  label: "Aprobar y pasar a M/E",       kind: "approve" },
  { from: ["pendiente_ic"],                  to: "rechazado_ic",                  role: "analista",  label: "Rechazar",                    kind: "reject", reason: true },
  { from: ["pendiente_me"],                  to: "aprobado",                      role: "revisor",   label: "Aprobar oferta",              kind: "approve" },
  { from: ["pendiente_me"],                  to: "rechazado_me",                  role: "revisor",   label: "Rechazar",                    kind: "reject", reason: true },
  { from: ["rechazado_ic", "rechazado_me"],  to: "en_proceso",                    role: "comercial", label: "Corregir y volver a empezar", kind: "advance" },
  { from: ["en_proceso", "pendiente_propuesta_comercial"], to: "concurrencia",    role: "comercial", label: "Marcar en concurrencia",      kind: "side", reason: true },
  { from: ["en_proceso", "pendiente_propuesta_comercial"], to: "no_prioridad",    role: "comercial", label: "Marcar sin prioridad",        kind: "side", reason: true },
  { from: ["concurrencia", "no_prioridad"],  to: "en_proceso",                    role: "comercial", label: "Reactivar",                   kind: "advance" },
  { from: ["en_proceso", "pendiente_propuesta_comercial", "pendiente_ic", "pendiente_me", "rechazado_ic", "rechazado_me", "concurrencia", "no_prioridad"],
    to: "desestimado", role: "comercial", label: "Desestimar", kind: "reject", reason: true },
];

// Líneas editables solo antes de la revisión (o tras un rechazo)
export const QUOTE_EDITABLE = ["en_proceso", "pendiente_propuesta_comercial", "rechazado_ic", "rechazado_me"];
export const QUOTE_OPEN = ["en_proceso", "pendiente_propuesta_comercial", "pendiente_ic", "pendiente_me", "rechazado_ic", "rechazado_me", "concurrencia", "no_prioridad"];

/** Rol de compras del usuario según los flags de useProcurementUser. */
export function procurementRole({ isAdmin, isComercial, isAnalista, isRevisor }) {
  if (isAdmin) return "admin";
  if (isComercial) return "comercial";
  if (isAnalista) return "analista";
  if (isRevisor) return "revisor";
  return null;
}

/** Transiciones disponibles para ese rol desde el estado actual. El admin ve todas las del estado. */
export function availableTransitions(status, role) {
  return QUOTE_TRANSITIONS.filter(t => t.from.includes(status) && (role === "admin" || t.role === role));
}

/** ¿Es válida la transición? (la usa el servidor simulado) */
export function isValidTransition(from, to, role) {
  if (role === "admin") return true;
  return QUOTE_TRANSITIONS.some(t => t.from.includes(from) && t.to === to && t.role === role);
}

/** Datos que hacen falta para aprobar (crean la operación). */
export const REQUIRED_TO_APPROVE = [
  { key: "flow_type", label: "Tipo de operación" },
  { key: "company", label: "Empresa" },
  { key: "merchandise", label: "Mercancía" },
  { key: "currency", label: "Moneda" },
];
export const missingToApprove = (q) => REQUIRED_TO_APPROVE.filter(f => !q?.[f.key]);

// Tipo de operación por defecto según el tipo de proveedor (§3.1)
export function defaultFlowType(supplier) {
  const t = String(supplier?.supplier_type ?? supplier?.tipo_proveedor ?? "").toLowerCase();
  const c = String(supplier?.comercializacion_type ?? "").toLowerCase();
  if (/mipyme|tcp/.test(t)) return "mipyme_tcp";
  if (/nacional|mixta/.test(t)) return "nacional";
  if (/plaza|nacionalizada|consignaci|online/.test(c)) return "plaza";
  return "importacion";
}
