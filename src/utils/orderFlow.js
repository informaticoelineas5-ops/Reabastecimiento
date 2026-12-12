// Flujo del PEDIDO tras el rediseño de compras (nov‑2026, ver BACKEND_2_CAMBIOS_REDISENO_COMPRAS.md §2):
//   borrador → enviado_proveedor → ofertado   (+ cancelado)
// La revisión de IC y M/E, el pago y el tránsito ya NO son del pedido: la revisión es de la Oferta (/supplier-quotes) y el
// pago y el tránsito, de la Operación. `ofertado` lo pone el servidor al registrarse una Oferta con este pedido.
// Mientras el backend migra, pueden llegar estados antiguos: se traducen con LEGACY_STATUS (solo para mostrar).

import { reviewStatusOf, reviewDemoOn } from "@/lib/orderReviewStore";

export const STEPS = [
  { key: "borrador",          label: "Borrador" },
  { key: "enviado_proveedor", label: "Enviado al proveedor" },
  { key: "ofertado",          label: "Ofertado" },
];

// Reunión 10-dic-2026: el pedido vuelve a tener revisión (IC → M/E) antes de enviarse. Mientras el servidor no la tenga,
// solo se ve con el modo de prueba encendido (lib/orderReviewStore.js).
export const REVIEW_STEPS = [
  { key: "borrador",          label: "Borrador" },
  { key: "revision_ic",       label: "Revisión IC" },
  { key: "revision_me",       label: "Revisión M/E" },
  { key: "aprobado",          label: "Aprobado" },
  { key: "enviado_proveedor", label: "Enviado al proveedor" },
  { key: "ofertado",          label: "Ofertado" },
];
const SERVER_REVIEW = ["revision_ic", "revision_me"];
/** ¿Se usa el flujo con revisión? (modo de prueba, o el servidor ya devuelve esos estados) */
export const orderReviewOn = (order) => reviewDemoOn() || SERVER_REVIEW.includes(order?.status);
export const stepsFor = (order) => (orderReviewOn(order) ? REVIEW_STEPS : STEPS);

// Estados antiguos (REAB 1.13 y anteriores) → estado nuevo equivalente
const LEGACY_STATUS = {
  pendiente_revision: "borrador", revision: "borrador",
  pendiente_ic: "borrador", pendiente_revisor: "borrador", aprobado: "borrador",
  enviado: "enviado_proveedor",
  confirmado: "ofertado", pagado: "ofertado", en_transito: "ofertado",
  salio_origen: "ofertado", en_camino: "ofertado", llego_destino: "ofertado", liberado_aduana: "ofertado",
  recibido: "ofertado", parcialmente_recibido: "ofertado",
};

/**
 * Estado que se muestra. `hasQuote`: el pedido ya tiene alguna Oferta registrada (con el servidor simulado de Ofertas,
 * el servidor real aún no lo pasa a `ofertado`, así que se deduce aquí).
 */
export function orderStatusKey(order, { hasQuote = false } = {}) {
  const raw = order?.status;
  if (raw === "cancelado") return "cancelado";
  if (SERVER_REVIEW.includes(raw)) return raw;
  const st = LEGACY_STATUS[raw] ?? (STEPS.some(s => s.key === raw) ? raw : "borrador");
  if (st === "borrador") return reviewStatusOf(order?.id) ?? "borrador";
  return st === "enviado_proveedor" && hasQuote ? "ofertado" : st;
}

/** Índice del paso actual en STEPS, o -1 si está cancelado. */
export function getOrderStepIndex(order, opts) {
  const k = orderStatusKey(order, opts);
  return k === "cancelado" ? -1 : stepsFor(order).findIndex(s => s.key === k);
}

export const ORDER_STATUS_CONFIG = {
  borrador:          { label: "Borrador",             className: "bg-muted/60 text-foreground border-border",          borderL: "border-l-border" },
  revision_ic:       { label: "Revisión IC",          className: "bg-warning/15 text-warning border-warning/25",       borderL: "border-l-warning" },
  revision_me:       { label: "Revisión M/E",         className: "bg-warning/15 text-warning border-warning/25",       borderL: "border-l-warning" },
  aprobado:          { label: "Aprobado",             className: "bg-primary/15 text-primary border-primary/25",       borderL: "border-l-primary" },
  enviado_proveedor: { label: "Enviado al proveedor", className: "bg-info/15 text-info border-info/25",         borderL: "border-l-info" },
  ofertado:          { label: "Ofertado",             className: "bg-success/15 text-success border-success/25",         borderL: "border-l-success" },
  cancelado:         { label: "Cancelado",            className: "bg-destructive/15 text-destructive border-destructive/25",            borderL: "border-l-destructive/60" },
};

/** Texto del estado para etiquetas y listados. */
export const orderFlowLabel = (order, opts) => ORDER_STATUS_CONFIG[orderStatusKey(order, opts)]?.label ?? order?.status ?? "—";
