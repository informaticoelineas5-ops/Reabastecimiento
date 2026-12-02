import React, { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/AuthContext";
import { GOOGLE_ERROR_KEY, onApiAuthSessionExpired } from "@/api/apiAuthClient";

// Minutos sin ninguna acción (ratón, teclado, toque, scroll) tras los cuales se cierra la sesión.
export const IDLE_LIMIT_MIN = 120;
// Minutos antes del cierre en que se avisa al usuario.
export const IDLE_WARN_MIN = 1;

const MSG_IDLE    = "Tu sesión se cerró por inactividad. Entra de nuevo.";
const MSG_EXPIRED = "Tu sesión caducó. Entra de nuevo.";
const EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "wheel"];

/**
 * Vigilante de sesión (montar una vez, dentro de AuthProvider y QueryClientProvider):
 *  - cierra la sesión tras IDLE_LIMIT_MIN minutos sin actividad (con aviso previo y botón «Seguir aquí»);
 *  - cierra la sesión si el servidor rechaza el token de sesión (caducó) al renovar el acceso.
 * Al cerrar limpia tokens y caché y deja el motivo para que el Login lo muestre.
 * Compara marcas de tiempo (no cuenta con un temporizador), así funciona aunque el navegador
 * congele la pestaña en segundo plano o el equipo se suspenda.
 */
export function useIdleLogout() {
  const { isAuthenticated, logout } = useAuth();
  const queryClient = useQueryClient();
  const last = useRef(Date.now());
  const [segundos, setSegundos] = useState(null);   // null = sin aviso; número = segundos que faltan

  const cerrar = useCallback((msg) => {
    try { sessionStorage.setItem(GOOGLE_ERROR_KEY, msg); } catch { /* sin almacenamiento */ }
    logout();                // borra tokens y deja la app sin sesión → aparece el Login
    queryClient.clear();     // nada de la sesión anterior queda en caché
    setSegundos(null);
  }, [logout, queryClient]);

  // Token de sesión rechazado por el servidor
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    return onApiAuthSessionExpired(() => cerrar(MSG_EXPIRED));
  }, [isAuthenticated, cerrar]);

  // Inactividad
  useEffect(() => {
    if (!isAuthenticated) { setSegundos(null); return undefined; }
    last.current = Date.now();
    let throttle = 0;
    const marca = () => {
      const now = Date.now();
      if (now - throttle < 1000) return;       // no más de una vez por segundo
      throttle = now;
      // Si ya se mostró el aviso, solo el botón «Seguir aquí» lo anula (evita que un roce lo oculte sin querer)
      if (now - last.current < (IDLE_LIMIT_MIN - IDLE_WARN_MIN) * 60000) last.current = now;
    };
    const revisar = () => {
      const idle = Date.now() - last.current;
      const limite = IDLE_LIMIT_MIN * 60000;
      if (idle >= limite) cerrar(MSG_IDLE);
      else if (idle >= limite - IDLE_WARN_MIN * 60000) setSegundos(Math.ceil((limite - idle) / 1000));
      else setSegundos(null);
    };
    EVENTS.forEach(e => window.addEventListener(e, marca, { passive: true }));
    const onVisible = () => { if (document.visibilityState === "visible") revisar(); };
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(revisar, 1000);
    return () => {
      EVENTS.forEach(e => window.removeEventListener(e, marca));
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(id);
    };
  }, [isAuthenticated, cerrar]);

  const seguir = useCallback(() => { last.current = Date.now(); setSegundos(null); }, []);
  return { segundos, seguir };
}

/** Aviso «Tu sesión se cerrará por inactividad» (sale el último minuto). */
export function IdleLogoutWatcher() {
  const { segundos, seguir } = useIdleLogout();
  if (segundos === null) return null;
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-xl border bg-background p-5 shadow-xl text-center space-y-3">
        <h2 className="text-base font-bold">¿Sigues ahí?</h2>
        <p className="text-sm text-muted-foreground">
          Tu sesión se cerrará por inactividad en <strong className="tabular-nums">{segundos}</strong> s.
        </p>
        <button onClick={seguir} className="w-full rounded-md bg-primary text-primary-foreground text-sm font-medium py-2 hover:opacity-90">
          Seguir aquí
        </button>
      </div>
    </div>
  );
}
