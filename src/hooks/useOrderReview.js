import { useSyncExternalStore } from "react";
import { subscribeReview, reviewSnapshot, getReview, listReviews, reviewDemoOn } from "@/lib/orderReviewStore";

/** Se vuelve a pintar cuando cambia algo de la revisión de pedidos (en esta pestaña o en otra). */
function useReviewVersion() {
  return useSyncExternalStore(subscribeReview, reviewSnapshot, reviewSnapshot);
}

/** Revisión de un pedido (null si no hay o el modo de prueba está apagado) y si el modo de prueba está encendido. */
export function useOrderReview(orderId) {
  useReviewVersion();
  return { review: getReview(orderId), demoOn: reviewDemoOn() };
}

/**
 * Avisos de la campana: IC ve los pedidos en «Revisión IC», M/E los de «Revisión M/E» y el comercial los suyos rechazados
 * o ya aprobados (listos para enviar). El admin ve los de IC y M/E.
 */
export function useOrderReviewAvisos(role, user) {
  useReviewVersion();
  if (!role) return [];
  const me = [user?.email, user?.full_name].filter(Boolean).map(v => String(v).toLowerCase());
  const mine = (r) => me.includes(String(r.order?.created_by ?? "").toLowerCase());
  const out = [];
  for (const r of listReviews()) {
    const name = `Pedido #${r.order?.code ?? r.id.slice(-6).toUpperCase()} · ${r.order?.supplier_name ?? ""}`;
    const link = `/procurement/PurchaseOrderDetail/${r.id}`;
    if (r.status === "revision_ic" && (role === "analista" || role === "admin")) out.push({ id: `po-${r.id}`, tone: "warning", title: "Pedido pendiente de revisión IC", desc: name, link });
    else if (r.status === "revision_me" && (role === "revisor" || role === "admin")) out.push({ id: `po-${r.id}`, tone: "warning", title: "Pedido pendiente de revisión M/E", desc: name, link });
    else if (role === "comercial" && mine(r) && r.status === "borrador" && r.rejection) out.push({ id: `po-${r.id}`, tone: "destructive", title: "Te rechazaron un pedido", desc: `${name}${r.rejection.reason ? ` — ${r.rejection.reason}` : ""}`, link });
    else if (role === "comercial" && mine(r) && r.status === "aprobado") out.push({ id: `po-${r.id}`, tone: "success", title: "Pedido aprobado: ya puedes enviarlo", desc: name, link });
  }
  return out.slice(0, 20);
}
