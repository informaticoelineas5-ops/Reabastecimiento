// Traduce cualquier error (de la API de REAB, de la API general o de la red) a una frase en español
// que diga QUÉ pasó y QUÉ hacer. Se usa en todos los avisos de error del flujo de compras.
import { toast } from "@/components/ui/use-toast";
import { reportIncident, esRuido } from "@/api/incidentReporter";

const BY_CODE = {
  NO_ROLES_IN_SYSTEM: "Tu usuario no tiene acceso a este sistema. Pide a un administrador que te asigne un rol.",
  INVALID_CREDENTIALS: "Correo o contraseña incorrectos.",
  FORBIDDEN: "Tu rol no tiene permiso para hacer esto.",
  NOT_FOUND: "No se encontró el registro. Puede que otra persona lo haya eliminado o que no te pertenezca.",
  CONFLICT: "Ese registro ya existe o fue modificado por otra persona. Recarga la página e inténtalo de nuevo.",
  RATE_LIMITED: "Se están enviando demasiados cambios seguidos. Espera un minuto e inténtalo de nuevo.",
  VALIDATION_ERROR: "Hay datos que el servidor no aceptó. Revisa los campos e inténtalo de nuevo.",
};

const BY_STATUS = {
  400: "El servidor no entendió la solicitud. Revisa los datos e inténtalo de nuevo.",
  401: "Tu sesión venció. Vuelve a iniciar sesión y repite la acción.",
  403: "Tu rol no tiene permiso para hacer esto, o el pedido ya no está en una etapa que lo permita.",
  404: "No se encontró el registro. Puede que otra persona lo haya eliminado o que no te pertenezca.",
  409: "Ese registro ya existe o fue modificado por otra persona. Recarga la página e inténtalo de nuevo.",
  413: "El archivo o el envío es demasiado grande.",
  422: "El servidor rechazó algunos datos. Revisa los campos e inténtalo de nuevo.",
  429: "Se están enviando demasiados cambios seguidos. Espera un minuto e inténtalo de nuevo.",
  500: "Error interno del servidor. Inténtalo de nuevo en unos minutos; si sigue igual, avisa a soporte.",
  502: "El servidor no está disponible en este momento. Inténtalo de nuevo en unos minutos.",
  503: "El servidor no está disponible en este momento. Inténtalo de nuevo en unos minutos.",
  504: "El servidor tardó demasiado en responder. Inténtalo de nuevo en unos minutos.",
};

// Solo el mensaje decide: un TypeError de código («Cannot read properties of undefined») no es un fallo de red
const isNetwork = (err) => /failed to fetch|networkerror|network request failed|load failed/i.test(err?.message ?? "");

/** Detalles de validación (422) como texto corto: «campo: motivo». */
function detailsText(details) {
  if (!details) return "";
  const list = Array.isArray(details) ? details : Array.isArray(details.issues) ? details.issues : [];
  const parts = list.slice(0, 3).map(d => {
    if (typeof d === "string") return d;
    const campo = d.path ? [].concat(d.path).join(".") : d.field;
    const msg = d.message || d.msg || d.code;
    return campo && msg ? `${campo}: ${msg}` : msg || campo || "";
  }).filter(Boolean);
  return parts.join("; ");
}

/**
 * Mensaje final para el usuario.
 * @param {*} err       el error capturado
 * @param {string} [accion] qué se intentaba, p. ej. "guardar el pedido" → «No se pudo guardar el pedido. …»
 */
export function friendlyError(err, accion) {
  let causa;
  if (isNetwork(err)) causa = "No hay conexión con el servidor. Revisa tu internet (o la VPN) e inténtalo de nuevo.";
  else {
    // Mensaje propio del servidor (ya viene en español) y, si no, uno genérico por código/estado
    const server = err?.userMessage;
    const generic = BY_CODE[err?.code] || BY_STATUS[err?.status];
    causa = server && !/^(internal|error)$/i.test(server) ? server : generic;
    const det = detailsText(err?.details);
    if (det && causa && !causa.includes(det)) causa += ` (${det})`;
    if (!causa) causa = err?.status ? `El servidor respondió con un error (${err.status}).` : (err?.message || "Error desconocido.");
  }
  return accion ? `No se pudo ${accion}. ${causa}` : causa;
}

/** Muestra el error como aviso rojo con la causa. */
export function toastError(err, accion) {
  toast({
    title: accion ? `No se pudo ${accion}` : "Ocurrió un error",
    description: friendlyError(err),
    variant: "destructive",
  });
}

// ── Red de seguridad global: ningún fallo de la API queda en silencio ──
let lastShown = { text: "", at: 0 };
export function reportGlobalError(err, accion) {
  if (!err || err.name === "AbortError") return;
  // Error de código (no de la API ni de la red): incidencia automática y aviso genérico
  if (!(err.status || isNetwork(err))) return reportCodeError(err, accion);
  if (err.status === 401) return;   // el cierre de sesión ya lo gestiona el login
  const text = friendlyError(err, accion);
  const now = Date.now();
  if (text === lastShown.text && now - lastShown.at < 8000) return;   // sin avisos repetidos
  lastShown = { text, at: now };
  toast({ title: accion ? `No se pudo ${accion}` : "Ocurrió un error", description: friendlyError(err), variant: "destructive" });
}

export function installGlobalErrorHandlers() {
  if (typeof window === "undefined" || window.__reabErrHandlers) return;
  window.__reabErrHandlers = true;
  window.addEventListener("unhandledrejection", (e) => reportGlobalError(e.reason));
  // Errores de código sueltos (p. ej. dentro de un clic): sin esto, la acción falla sin que nadie se entere
  window.addEventListener("error", (e) => reportCodeError(e.error ?? { message: e.message }, undefined, e.filename));
}

/** Error de código: crea la incidencia (el aviso con su número lo muestra incidentReporter) y avisa al usuario. */
function reportCodeError(err, accion, filename) {
  if (esRuido(err, filename)) return;
  reportIncident({ kind: "codigo", message: err?.message ?? String(err), stack: err?.stack });
  const now = Date.now();
  const text = `codigo:${err?.message}`;
  if (text === lastShown.text && now - lastShown.at < 8000) return;
  lastShown = { text, at: now };
  toast({
    title: accion ? `No se pudo ${accion}` : "Ocurrió un error inesperado",
    description: "Es un fallo del sistema, no de lo que hiciste. Recarga la página (F5) e inténtalo de nuevo.",
    variant: "destructive",
  });
}
