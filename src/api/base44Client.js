// Cliente de datos de la web. El nombre «base44» viene de la plataforma donde nació el proyecto y se conserva
// para no tocar los ~40 archivos que lo importan; ya no tiene nada de Base44 ni de Supabase:
//  · base44.auth      → sesión e identidad desde el IS (token JWT + roles del sistema en /user-roles/me).
//  · base44.entities  → cada entidad se lee y escribe en la API de REAB (reabApiClient, REAB_ENTITIES).
import { createReabEntityAdapter, REAB_ENTITIES } from "./reabApiClient";
import { tokenStore } from "./tokenStore";
import { apiAuthClearTokens, apiAuthRefreshToken } from "./apiAuthClient";
import { setAuditorMode } from "./auditorGuard";

// Fetches the role assigned to this user in the 'reabastecimiento' system from IS.
// Response shape: { "roles": [{ "name": "admin", "system": { "slug": "reabastecimiento" } }, ...] }
async function fetchUserRoles(token) {
  try {
    const res = await fetch('https://apiauth.mercadoelineas.com/api/user-roles/me', {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) return null;                       // no se pudo consultar: NO es lo mismo que «sin roles»
    const json = await res.json();
    const roles = json.roles ?? json.data?.roles ?? [];
    // Un usuario puede tener varios roles en el sistema (p. ej. cardista y analista)
    return roles.filter(r => r.system?.slug === 'reabastecimiento').map(r => r.name).filter(Boolean);
  } catch {
    return null;
  }
}

// ── Auth adapter (mirrors base44.auth API) ─────────────────
const authAdapter = {
  async me() {
    let token = tokenStore.get();
    if (!token) throw new Error('Not authenticated');

    const readClaims = (t) => {
      try {
        const b64 = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        // atob devuelve bytes sueltos: hay que decodificarlos como UTF-8 o los acentos salen rotos («LeÃ³n» en vez de «León»)
        const bin = atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '='));
        return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
      } catch { return null; }
    };

    // Identity comes from JWT claims (no /auth/me endpoint exists on IS)
    let claims = readClaims(token);

    // El JWT dura 5 min. Si el reloj de ESTA PC dice que ya venció (puede ser verdad, o que el reloj/zona
    // horaria de la PC esté mal), no se cierra la sesión: se pide uno nuevo al servidor con el token de sesión.
    // Un token recién entregado por el servidor se acepta sin comparar su vencimiento con la hora local.
    if (claims?.exp && claims.exp * 1000 < Date.now()) {
      const fresh = await apiAuthRefreshToken();
      if (!fresh) {
        apiAuthClearTokens();
        throw new Error('Session expired');
      }
      token = fresh;
      claims = readClaims(token);
    }

    if (!claims?.sub && !claims?.email) {
      throw new Error('Invalid token');
    }

    // Role comes from IS user-roles endpoint (filtered to reabastecimiento system)
    const roles = await fetchUserRoles(token);
    // Sin ningún rol asignado en este sistema NO se entra (antes se le daba «consulta»).
    if (roles === null) {
      const err = new Error('No se pudieron verificar tus permisos. Inténtalo de nuevo en unos segundos.');
      err.code = 'ROLES_UNAVAILABLE';
      throw err;
    }
    if (!roles.length) {
      const err = new Error('Tu usuario no tiene acceso a Reabastecimiento. Pide a un administrador que te asigne un rol.');
      err.code = 'NO_ROLES';
      throw err;
    }
    const role = roles[0];
    setAuditorMode(roles.includes('auditor') && !roles.some(r => r !== 'auditor'));

    return {
      id:        claims.sub       ?? null,
      email:     claims.email     ?? null,
      role,
      roles,
      full_name: claims.name      ?? claims.fullName ?? null,
      status:    'active',
    };
  },

  // Los usuarios, roles y permisos se gestionan en Identity (elineas-auth); esta app solo los lee.
  // Delegates to me() — identity now comes from IS
  async getMyProfile(_userId, _email) {
    return this.me();
  },

  async logout(redirectUrl) {
    apiAuthClearTokens();
    if (redirectUrl) window.location.href = redirectUrl;
  },

  redirectToLogin() {
    // Handled internally by AuthContext — no external URL needed
  },
};

// ── base44-compatible client ───────────────────────────────
export const base44 = {
  auth: authAdapter,
  entities: new Proxy(
    {},
    {
      get: (_, entityName) => {
        if (typeof entityName !== "string") return undefined;   // símbolos (inspección, consola): no son entidades
        if (REAB_ENTITIES.has(entityName)) return createReabEntityAdapter(entityName);
        throw new Error(`Entidad desconocida: ${entityName} (no está en REAB_ENTITIES de reabApiClient.js)`);
      },
    }
  ),
};
