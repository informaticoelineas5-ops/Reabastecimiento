// Coreografía de entrada de las vistas (ver DESIGN.md → Motion).
//
//  · Tarjetas y bloques: aparecen de izquierda a derecha y de arriba abajo, en cascada (sube 20 px, opacidad, leve escala).
//  · Filas de tabla: las primeras caen una tras otra con un pequeño retardo.
//  · Títulos de página: aparecen desde la izquierda.
//  · Contenido de un panel lateral (detalle de producto…): aparece de arriba hacia abajo.
//  · Al abrir la aplicación, la barra lateral y la barra superior entran una sola vez.
//
// Todo con la API de animaciones del navegador (sin librerías), solo sobre transform y opacity, y desactivado con
// «reducir movimiento». Los datos de las vistas llegan de forma asíncrona, así que en vez de animar una vez al montar,
// un observador anima los bloques según van apareciendo durante la entrada de la página.
import { useLayoutEffect } from "react";

export const EASE_EXPO   = "cubic-bezier(0.16, 1, 0.3, 1)";      // salida exponencial: arranca rápido y frena suave
export const EASE_POWER3 = "cubic-bezier(0.215, 0.61, 0.355, 1)";
export const EASE_POWER4 = "cubic-bezier(0.165, 0.84, 0.44, 1)";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const canAnimate = (el) => !!el && typeof el.animate === "function" && !prefersReducedMotion();

function play(el, from, to, { duration, delay = 0, easing }) {
  try { el.animate([from, to], { duration, delay, easing, fill: "backwards" }); } catch { /* sin soporte */ }
}

const CARD_SEL = "[data-reveal], .stagger > *, .rounded-xl.border";
const SEL = `${CARD_SEL}, h1, tbody > tr`;
const MAX_CARDS = 28;
const MAX_ROWS = 14;

// Izquierda → derecha, arriba → abajo (las filas visuales se agrupan cada 40 px)
function byReadingOrder(a, b) {
  const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  const rowA = Math.round(ra.top / 40), rowB = Math.round(rb.top / 40);
  return rowA - rowB || ra.left - rb.left;
}

function visible(el) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > -40 && r.top < window.innerHeight + 80;
}

function animateBatch(els) {
  const live = els.filter(e => e.isConnected && visible(e));
  let cards = live.filter(e => e.matches(CARD_SEL) && !e.matches("tbody > tr"));
  // un bloque dentro de otro que ya entra no se anima por separado
  cards = cards.filter(e => !cards.some(o => o !== e && o.contains(e)));
  cards.sort(byReadingOrder).slice(0, MAX_CARDS).forEach((el, i) =>
    play(el, { opacity: 0, transform: "translateY(20px) scale(0.985)" }, { opacity: 1, transform: "none" },
      { duration: 800, delay: Math.min(i * 55, 600), easing: EASE_EXPO }));

  live.filter(e => e.matches("tbody > tr")).sort(byReadingOrder).slice(0, MAX_ROWS).forEach((el, i) =>
    play(el, { opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" },
      { duration: 550, delay: 250 + i * 35, easing: EASE_POWER3 }));

  live.filter(e => e.matches("h1")).forEach((el, i) =>
    play(el, { opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" },
      { duration: 600, delay: i * 60, easing: EASE_POWER3 }));
}

/**
 * Observa el contenedor de la página y anima sus tarjetas, filas y títulos según aparecen.
 * Ventana de entrada: 4 s desde que se abre la vista (para dar tiempo a los datos) y 1,2 s más tras cada tanda; pasada
 * la ventana, los cambios (filtrar, paginar, escribir en un buscador) no se animan.
 * `routeKey` reinicia el observador al cambiar de página. Las páginas de Bodegones/FF no se animan.
 */
export function useRevealRoot(ref, routeKey) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!canAnimate(root) || /^(bodegones|ff)\//.test(routeKey ?? "")) return undefined;

    let until = performance.now() + 4000;
    let raf = 0;
    const queue = new Set();
    const seen = new WeakSet();

    const flush = () => {
      raf = 0;
      const els = [...queue]; queue.clear();
      if (!els.length) return;
      until = Math.max(until, performance.now() + 1200);
      animateBatch(els);
    };
    const add = (el) => {
      if (seen.has(el) || el.closest("[data-no-reveal]")) return;
      seen.add(el); queue.add(el);
      if (!raf) raf = requestAnimationFrame(flush);
    };
    const consider = (n) => {
      if (n.nodeType !== 1) return;
      if (n.matches(SEL)) add(n);
      n.querySelectorAll(SEL).forEach(add);
    };

    consider(root);
    const mo = new MutationObserver((muts) => {
      if (performance.now() > until) return;
      for (const m of muts) m.addedNodes.forEach(consider);
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => { mo.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [ref, routeKey]);
}

/** Entrada única de la aplicación: la barra lateral desde la izquierda y la barra superior desde arriba. */
export function revealShell(aside, header) {
  if (!canAnimate(aside) || window.innerWidth < 1024) return;
  play(aside, { opacity: 0, transform: "translateX(-30px)" }, { opacity: 1, transform: "none" }, { duration: 700, easing: EASE_EXPO });
  aside.querySelectorAll("nav a, nav [data-sidebar=group-label]").forEach((el, i) =>
    play(el, { opacity: 0, transform: "translateX(-10px)" }, { opacity: 1, transform: "none" },
      { duration: 500, delay: 100 + Math.min(i * 25, 500), easing: EASE_POWER3 }));
  if (header) [...header.children].forEach((el, i) =>
    play(el, { opacity: 0, transform: "translateY(-12px)" }, { opacity: 1, transform: "none" },
      { duration: 600, delay: 150 + i * 50, easing: EASE_EXPO }));
}

/**
 * Contenido de un panel lateral: sus bloques aparecen de arriba hacia abajo. Como el contenido suele llegar después de
 * abrir el panel (hay que cargar el producto), se siguen animando los bloques que se añaden durante 2 s.
 * Devuelve la función que detiene el observador.
 */
export function revealChildren(el) {
  if (!canAnimate(el)) return undefined;
  const isClose = (k) => k.matches("button[class*='absolute']");
  const container = () => {
    let c = el;
    for (let d = 0; d < 3; d++) {
      const kids = [...c.children].filter(k => !isClose(k));
      if (kids.length === 1 && kids[0].children.length > 1) c = kids[0]; else break;
    }
    return c;
  };
  const seen = new WeakSet();
  const run = (list, startAt = 0) => list.filter(k => !seen.has(k)).slice(0, 14).forEach((k, i) => {
    seen.add(k);
    play(k, { opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" },
      { duration: 450, delay: 80 + (startAt + i) * 40, easing: EASE_POWER3 });
  });

  run([...container().children].filter(k => !isClose(k)));

  const mo = new MutationObserver(() => {
    const c = container();
    const fresh = [...c.children].filter(k => !isClose(k) && !seen.has(k));
    if (fresh.length) run(fresh);
  });
  mo.observe(el, { childList: true, subtree: true });
  const stop = setTimeout(() => mo.disconnect(), 2000);
  return () => { clearTimeout(stop); mo.disconnect(); };
}
