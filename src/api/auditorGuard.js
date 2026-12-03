// Rol «Auditor»: ve todas las vistas pero no puede cambiar nada.
// Barrera única en el navegador: mientras el modo auditor esté activo, cualquier petición que no sea de lectura
// (POST / PUT / PATCH / DELETE) hacia las APIs de la empresa se corta aquí con un aviso claro, sin llegar al servidor.
// Solo se dejan pasar el inicio/renovación de sesión y las cosas personales (preferencias y filtros guardados).
// OJO: esto es una ayuda de la interfaz. La protección real tiene que estar también en el servidor (403 al Auditor).

let auditor = false;
export const setAuditorMode = (v) => { auditor = !!v; };
export const isAuditorMode = () => auditor;

export const AUDITOR_MSG = 'Tu rol es Auditor: puedes ver y descargar todo, pero no modificar datos.';

const HOSTS = ['apireab.mercadoelineas.com', 'api.mercadoelineas.com'];
// Las solicitudes al equipo también: el estándar del departamento pide que todo usuario pueda reportar errores y mejoras.
const PERMITIDAS = [/\/auth\//, /\/saved-filters(\/|$|\?)/, /\/support-requests(\/|$|\?)/];   // sesión, filtros guardados y solicitudes

export function installAuditorGuard() {
  if (typeof window === 'undefined' || window.__auditorGuard) return;
  window.__auditorGuard = true;
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (auditor) {
      try {
        const method = String(init?.method || (typeof input !== 'string' ? input?.method : '') || 'GET').toUpperCase();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
          const url = new URL(typeof input === 'string' ? input : (input?.url ?? String(input)), window.location.href);
          if (HOSTS.includes(url.hostname) && !PERMITIDAS.some(re => re.test(url.pathname + url.search))) {
            const err = new Error(AUDITOR_MSG);
            err.status = 403;
            err.userMessage = AUDITOR_MSG;
            return Promise.reject(err);
          }
        }
      } catch { /* si no se puede analizar, se deja pasar */ }
    }
    return original(input, init);
  };
}
