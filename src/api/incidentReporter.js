// Incidencias automáticas (Estándar de sistemas del departamento, «Solicitudes e incidencias»):
// cuando el sistema falla (error 5xx de una API o error de código), se crea una incidencia sin que el usuario haga nada
// y se le dice su número. El backend de REAB la reenvía al IS, que la asigna al técnico de guardia y agrupa las repetidas.
// Contrato con el backend: CONTRATO_FRONT_SOLICITUDES.md → «Incidencias automáticas».
//
// Reglas en el navegador:
//  · El mismo fallo (misma «huella») se envía una sola vez cada 10 min; las repeticiones reutilizan el número.
//  · Como mucho 10 incidencias distintas cada 10 min por pestaña (si algo se rompe en cadena, no se inunda al equipo).
//  · Si el backend aún no tiene el endpoint (404/405/501), se deja de intentar hasta recargar la página.
//  · En local (npm run dev) no se envía nada: solo se escribe en la consola.
//  · Nunca se envían cuerpos de petición, tokens ni datos del formulario: solo qué falló, dónde y en qué versión.
import { reabRequest } from "./reabApiClient";
import { toast } from "@/components/ui/use-toast";
import { APP_VERSION } from "@/lib/version";

const PATH = "/support-requests/incidents";
const VENTANA = 10 * 60 * 1000;
const MAX_POR_VENTANA = 10;

const enviadas = new Map();   // huella → { at, promise }
let disponible = true;

/** Huella corta y estable de un fallo: mismo tipo, mismo endpoint (sin ids) y mismo mensaje = misma incidencia. */
function huella(parts) {
  const s = parts.filter(Boolean).join("|");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}
const sinIds = (p) => String(p ?? "").split("?")[0]
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id")
  .replace(/\/\d+(?=\/|$)/g, "/:id");
const primeraLinea = (m) => String(m ?? "").split("\n")[0].slice(0, 300);
const rutaActual = () => (typeof window !== "undefined" ? window.location.hash.replace(/^#/, "").split("?")[0] || "/" : "");

/** ¿Es la propia llamada de incidencias? (no se reporta a sí misma) */
export const esRutaIncidencias = (urlPath) => String(urlPath ?? "").startsWith(PATH);

/**
 * Registra una incidencia. Devuelve una promesa con `{ number }` o `null` si no se pudo (nunca lanza).
 * @param {object} i
 * @param {"api"|"codigo"|"pantalla"} i.kind   fallo de API (5xx), error de código suelto o pantalla que dejó de funcionar
 * @param {string} i.message
 * @param {number} [i.status]  @param {string} [i.method]  @param {string} [i.endpoint]  @param {string} [i.api]
 * @param {string} [i.stack]   @param {string} [i.requestId]
 * @param {boolean} [i.silencioso]  no mostrar el aviso con el número (quien llama lo muestra a su manera)
 */
export function reportIncident(i) {
  try {
    const endpoint = sinIds(i.endpoint);
    const message = primeraLinea(i.message);
    const fp = huella([i.kind, i.api, i.status, i.method, endpoint, message, APP_VERSION]);
    const now = Date.now();

    const previa = enviadas.get(fp);
    if (previa && now - previa.at < VENTANA) return previa.promise;

    if (import.meta.env.DEV) {
      console.warn("[incidencia] (en local no se envía)", { ...i, fingerprint: fp });
      return Promise.resolve(null);
    }
    if (!disponible) return Promise.resolve(null);
    const recientes = [...enviadas.values()].filter(v => now - v.at < VENTANA).length;
    if (recientes >= MAX_POR_VENTANA) return Promise.resolve(null);

    const body = {
      fingerprint: fp,
      kind: i.kind,
      message,
      ...(i.status ? { status: i.status } : {}),
      ...(i.method ? { method: i.method } : {}),
      ...(endpoint ? { endpoint } : {}),
      ...(i.api ? { api: i.api } : {}),
      ...(i.requestId ? { request_id: i.requestId } : {}),
      ...(i.stack ? { stack: String(i.stack).slice(0, 4000) } : {}),
      route: rutaActual(),
      version: APP_VERSION,
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 300) : undefined,
      occurred_at: new Date(now).toISOString(),
    };

    const promise = reabRequest("POST", PATH, { body })
      .then(res => {
        const d = res && typeof res === "object" && "data" in res ? res.data : res;
        const number = d?.number ?? d?.id ?? null;
        if (number == null) return null;
        const out = { number, grouped: !!d?.grouped };
        if (!i.silencioso) {
          toast({
            title: `Incidencia #${number} registrada`,
            description: out.grouped
              ? "Este fallo ya estaba reportado; se sumó a esa incidencia. El equipo de guardia lo está atendiendo."
              : "El equipo de guardia ya está avisado. No hace falta que lo reportes; si quieres añadir detalles, usa «Errores y mejoras» y menciona ese número.",
            duration: 12000,
          });
        }
        return out;
      })
      .catch(e => {
        if ([404, 405, 501].includes(e?.status)) disponible = false;   // el backend aún no lo tiene
        return null;
      });

    enviadas.set(fp, { at: now, promise });
    return promise;
  } catch {
    return Promise.resolve(null);
  }
}

/** Errores que no son fallos del sistema: avisos del navegador, extensiones, cancelaciones. */
export function esRuido(err, filename) {
  const msg = String(err?.message ?? err ?? "");
  if (!msg || err?.name === "AbortError") return true;
  if (/ResizeObserver loop|^Script error\.?$|Non-Error promise rejection|cancell?ed/i.test(msg)) return true;
  const src = `${filename ?? ""} ${err?.stack ?? ""}`;
  return /(chrome|moz|safari(-web)?)-extension:\/\//.test(src);
}
