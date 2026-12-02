// Comparación «pedido contra Oferta» (§3.4 del contrato). En producción la calcula el servidor y llega en `quote.comparison`;
// esta función solo la usa el servidor simulado (o si el servidor aún no la envía). Es informativa: nada se acepta ni rechaza.

const norm = (v) => String(v ?? "").trim().toLowerCase();
const r1 = (n) => Math.round(n * 10) / 10;
const pct = (a, b) => (b ? r1(((a - b) / b) * 100) : null);

/**
 * @param orderItems  líneas del pedido (PurchaseOrderItem): id, internal_product_code, supplier_product_code, product_name, final_qty, unit_cost, status
 * @param quoteItems  líneas de la Oferta: id, purchase_order_item_id, internal_product_code, supplier_product_code, product_name, offered_qty, unit_price
 * @param lastPaid    Map<código, precio> con el último precio aprobado de ese producto y proveedor (opcional)
 */
export function computeComparison(orderItems = [], quoteItems = [], lastPaid = new Map()) {
  const ordered = orderItems.filter(i => i.status !== "excluded");
  const byId = new Map(ordered.map(i => [i.id, i]));
  const byInternal = new Map(ordered.filter(i => i.internal_product_code).map(i => [norm(i.internal_product_code), i]));
  const bySupplier = new Map(ordered.filter(i => i.supplier_product_code).map(i => [norm(i.supplier_product_code), i]));
  const used = new Set();
  const lines = [];

  for (const q of quoteItems) {
    let o = (q.purchase_order_item_id && byId.get(q.purchase_order_item_id)) || null;
    if (!o && q.internal_product_code) o = byInternal.get(norm(q.internal_product_code)) ?? null;
    if (!o && q.supplier_product_code) o = bySupplier.get(norm(q.supplier_product_code)) ?? null;
    if (o && used.has(o.id)) o = null;
    if (o) used.add(o.id);
    const code = q.internal_product_code || o?.internal_product_code || q.supplier_product_code;
    const last = lastPaid.get(norm(code)) ?? null;
    const orderedQty = o ? Number(o.final_qty ?? 0) : null;
    const offeredQty = Number(q.offered_qty ?? 0);
    const orderedPrice = o ? Number(o.unit_cost ?? 0) : null;
    const offeredPrice = Number(q.unit_price ?? 0);
    lines.push({
      purchase_order_item_id: o?.id ?? null, supplier_quote_item_id: q.id,
      internal_product_code: code ?? null, product_name: q.product_name || o?.product_name || "",
      ordered_qty: orderedQty, offered_qty: offeredQty,
      qty_diff: o ? offeredQty - orderedQty : null, qty_diff_pct: o ? pct(offeredQty, orderedQty) : null,
      ordered_price: orderedPrice, offered_price: offeredPrice,
      price_diff_pct: o ? pct(offeredPrice, orderedPrice) : null,
      last_paid_price: last, last_paid_diff_pct: last != null ? pct(offeredPrice, last) : null,
      match: o ? "matched" : "added",
    });
  }
  for (const o of ordered) {
    if (used.has(o.id)) continue;
    lines.push({
      purchase_order_item_id: o.id, supplier_quote_item_id: null,
      internal_product_code: o.internal_product_code ?? null, product_name: o.product_name || o.supplier_product_name || "",
      ordered_qty: Number(o.final_qty ?? 0), offered_qty: 0, qty_diff: -Number(o.final_qty ?? 0), qty_diff_pct: -100,
      ordered_price: Number(o.unit_cost ?? 0), offered_price: null, price_diff_pct: null,
      last_paid_price: null, last_paid_diff_pct: null, match: "missing",
    });
  }

  const matched = lines.filter(l => l.match === "matched");
  const totalOrdered = ordered.reduce((s, o) => s + Number(o.final_qty ?? 0) * Number(o.unit_cost ?? 0), 0);
  const totalOffered = quoteItems.reduce((s, q) => s + Number(q.offered_qty ?? 0) * Number(q.unit_price ?? 0), 0);
  const qtyOrdered = ordered.reduce((s, o) => s + Number(o.final_qty ?? 0), 0);
  const qtyCovered = matched.reduce((s, l) => s + Math.min(l.offered_qty, l.ordered_qty), 0);
  return {
    summary: {
      lines_ordered: ordered.length, lines_offered: quoteItems.length,
      lines_missing: lines.filter(l => l.match === "missing").length, lines_added: lines.filter(l => l.match === "added").length,
      qty_fill_rate_pct: qtyOrdered ? r1((qtyCovered / qtyOrdered) * 100) : null,
      total_ordered: Math.round(totalOrdered * 100) / 100, total_offered: Math.round(totalOffered * 100) / 100,
      total_diff_pct: pct(totalOffered, totalOrdered),
    },
    lines,
  };
}
