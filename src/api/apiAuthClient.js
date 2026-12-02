import { tokenStore } from './tokenStore';

const AUTH_BASE = 'https://apiauth.mercadoelineas.com/api';

// Clave de servicio que se envía en el sign-in (viene de .env.local → VITE_SERVICE_KEY)
const SERVICE_KEY = import.meta.env.VITE_SERVICE_KEY?.trim();

// JWT de corta duración (5 min) — usado en todas las llamadas API
const elineasStore = {
  set(t) { try { localStorage.setItem('elineas_jwt', t); } catch {} },
  clear() { try { localStorage.removeItem('elineas_jwt'); } catch {} },
};

// Token de sesión (7 días) — usado solo para renovar el JWT
const SESSION_KEY = 'reab_session_token';
const sessionStore = {
  get()      { try { return localStorage.getItem(SESSION_KEY); }       catch { return null; } },
  set(token) { try { localStorage.setItem(SESSION_KEY, token); }       catch {} },
  clear()    { try { localStorage.removeItem(SESSION_KEY); }           catch {} },
};

export async function apiAuthLogin(email, password) {
  const res = await fetch(`${AUTH_BASE}/auth/sign-in`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', ...(SERVICE_KEY ? { 'x-service-key': SERVICE_KEY } : {}) },
    // Sistema único `api-reab` (el mismo token vale en la API general y en la de REAB)
    body:    JSON.stringify({ email, password, rememberMe: true, systemSlug: 'api-reab' }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let code, serverMsg;
    try { const b = JSON.parse(text); code = b?.code ?? b?.error?.code; serverMsg = typeof b?.error === 'string' ? b.error : b?.error?.message; } catch { /* cuerpo no JSON */ }
    const friendly = {
      NO_ROLES_IN_SYSTEM:  'Tu usuario no tiene acceso a este sistema todavía. Pide a un administrador que te asigne un rol en «api-reab».',
      INVALID_CREDENTIALS: 'Correo o contraseña incorrectos.',
      CAPTCHA_FAILED:      'No se pudo verificar el acceso. Inténtalo de nuevo.',
      SERVICE_KEY_INVALID: 'La aplicación no está autorizada para iniciar sesión (clave de servicio inválida). Avisa a soporte.',
      RATE_LIMITED:        'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
    }[code];
    throw new Error(friendly || serverMsg || (res.status === 401 ? 'Correo o contraseña incorrectos.' : `No se pudo iniciar sesión (${res.status}).`));
  }

  // Token de sesión (7 días) viene en el header
  const sessionToken = res.headers.get('set-auth-token');
  if (sessionToken) sessionStore.set(sessionToken);

  const json  = await res.json();
  const token = json.token;
  if (!token) throw new Error('El servidor de autenticación no devolvió un token');

  tokenStore.set(token);
  elineasStore.set(token);
  return json;
}

// ── Entrar con Google ──────────────────────────────────────────────────────────
// Flujo con PKCE que expone apiauth:
//  1) apiAuthStartGoogle(): genera un verificador al azar, guarda su copia y manda al navegador a
//     GET /auth/google/start?redirect_to=…&code_challenge=… (apiauth lo lleva a Google).
//  2) Google devuelve al usuario a apiauth, que lo identifica por su correo y lo devuelve a esta web con ?code=…
//  3) apiAuthCompleteGoogle(): POST /auth/google/exchange { code, code_verifier } → token de sesión + JWT, como en el login normal.
const GOOGLE_VERIFIER = 'reab_google_verifier';
export const GOOGLE_ERROR_KEY = 'reab_google_error';

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function apiAuthStartGoogle() {
  if (!window.crypto?.subtle) throw new Error('Este navegador no permite iniciar con Google. Usa tu correo y contraseña.');
  const verifier  = b64url(window.crypto.getRandomValues(new Uint8Array(48)));            // 64 caracteres (mínimo exigido: 43)
  const challenge = b64url(new Uint8Array(await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  try { localStorage.setItem(GOOGLE_VERIFIER, verifier); } catch { throw new Error('El navegador bloquea el almacenamiento: no se puede iniciar con Google.'); }
  const params = new URLSearchParams({ redirect_to: `${window.location.origin}/`, code_challenge: challenge });
  window.location.assign(`${AUTH_BASE}/auth/google/start?${params}`);
}

/** Datos que apiauth deja en la dirección al volver de Google (?code=… o ?error=…), en la parte de búsqueda o tras el #. */
function googleReturnParams() {
  const q = new URLSearchParams(window.location.search);
  const h = new URLSearchParams((window.location.hash.split('?')[1] ?? ''));
  return { code: q.get('code') || h.get('code'), error: q.get('error') || h.get('error') };
}

/** ¿Venimos de vuelta de Google? Hay verificador guardado y la dirección trae code o error. */
export function apiAuthGooglePending() {
  try {
    if (!localStorage.getItem(GOOGLE_VERIFIER)) return false;
    const { code, error } = googleReturnParams();
    return !!(code || error);
  } catch { return false; }
}

/** Intercambia el código por el token de sesión y el JWT. Devuelve el JWT o lanza un error entendible. */
export async function apiAuthCompleteGoogle() {
  const { code, error } = googleReturnParams();
  let verifier = null;
  try { verifier = localStorage.getItem(GOOGLE_VERIFIER); localStorage.removeItem(GOOGLE_VERIFIER); } catch { /* sin almacenamiento */ }
  try { window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash.split('?')[0]}`); } catch { /* sin historial */ }

  const fail = (msg) => { try { sessionStorage.setItem(GOOGLE_ERROR_KEY, msg); } catch { /* sin almacenamiento */ } throw new Error(msg); };
  if (error) {
    fail(/access_denied/i.test(error) ? 'Cancelaste el acceso con Google.'
      : /no.?user|not.?found|unknown|no_account/i.test(error) ? 'Ese correo de Google no tiene cuenta en el sistema. Pide a un administrador que lo registre.'
      : `Google no pudo verificar tu cuenta (${error}).`);
  }
  if (!code || !verifier) fail('No se pudo completar el acceso con Google. Inténtalo de nuevo.');

  let res;
  try {
    res = await fetch(`${AUTH_BASE}/auth/google/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(SERVICE_KEY ? { 'x-service-key': SERVICE_KEY } : {}) },
      body: JSON.stringify({ code, code_verifier: verifier, systemSlug: 'api-reab' }),
    });
  } catch { fail('No hay conexión con el servidor de acceso. Revisa tu internet e inténtalo de nuevo.'); }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const c = json?.code ?? json?.error?.code;
    fail({
      NO_ROLES_IN_SYSTEM: 'Tu usuario no tiene acceso a este sistema todavía. Pide a un administrador que te asigne un rol en «api-reab».',
      INVALID_CODE:       'El acceso con Google caducó. Pulsa «Continuar con Google» otra vez.',
      USER_NOT_FOUND:     'Ese correo de Google no tiene cuenta en el sistema. Pide a un administrador que lo registre.',
    }[c] || (typeof json?.error === 'string' ? json.error : null) || `No se pudo completar el acceso con Google (${res.status}).`);
  }

  const sessionToken = res.headers.get('set-auth-token');
  if (sessionToken) sessionStore.set(sessionToken);
  const token = json?.token ?? json?.data?.token;
  if (!token) fail('El servidor de acceso no devolvió el token. Inténtalo de nuevo o entra con tu correo y contraseña.');

  tokenStore.set(token);
  elineasStore.set(token);
  return token;
}

export function apiAuthClearTokens() {
  tokenStore.clear();
  elineasStore.clear();
  sessionStore.clear();
}

// Renueva el JWT usando el token de sesión (7 días).
// El JWT dura ~5 min; llamar cada 3 min.
let _refreshCount = 0;

// Quien quiera enterarse de que la sesión (7 días) ya no se puede renovar se registra aquí; devuelve la función para darse de baja.
const _sessionExpiredListeners = new Set();
export function onApiAuthSessionExpired(fn) {
  _sessionExpiredListeners.add(fn);
  return () => _sessionExpiredListeners.delete(fn);
}

export async function apiAuthRefreshToken() {
  const sessionToken = sessionStore.get();
  const callN = ++_refreshCount;
  const time  = new Date().toLocaleTimeString();

  if (!sessionToken) {
    // Sin session token: el usuario no ha hecho login o la sesión fue limpiada
    console.warn(`[auth-refresh #${callN} ${time}] Sin session token — skip`);
    return null;
  }

  try {
    const res  = await fetch(`${AUTH_BASE}/auth/token`, {
      method:  'GET',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const json = await res.json().catch(() => null);

    if (res.ok && json?.token) {
      tokenStore.set(json.token);
      elineasStore.set(json.token);
      return json.token;
    }
    // El servidor rechazó el token de sesión (caducó o fue anulado): no se puede renovar nunca más → avisar para cerrar sesión
    if (res.status === 401 || res.status === 403) _sessionExpiredListeners.forEach(fn => { try { fn(); } catch { /* listener roto */ } });
  } catch (e) {
    console.warn(`[auth-refresh #${callN}] error: ${e.message}`);
  }

  console.warn(`[auth-refresh #${callN}] ✗ refresh fallido`);
  return null;
}
