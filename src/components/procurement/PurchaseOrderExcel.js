// Pedido en Excel: el mismo contenido que el PDF para el proveedor (mismas líneas y bloques), en una hoja editable.
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { splitNotes } from "@/lib/orderMeta";
import { buildOrderLines } from "@/components/procurement/PurchaseOrderPDF";

const num = (v) => (v == null || isNaN(Number(v)) ? 0 : Math.round(Number(v) * 100) / 100);

export function generatePurchaseOrderExcel(order, items, opts = {}) {
  const { supplierLines, displayLines } = buildOrderLines(items, opts.previousKeys);
  const cur = order.currency || "USD";
  const orderNum = String(order.order_number || order.id?.slice(-8) || "").toUpperCase();
  const fecha = order.created_date ? format(new Date(order.created_date), "dd/MM/yyyy") : "";

  const head = [
    ["ORDEN DE COMPRA", `#${orderNum}`],
    ["Proveedor", order.supplier_name || "—"],
    ["Fecha", fecha],
    ["Moneda", cur],
    ["Catálogo origen", order.offer_name || "—"],
    [],
  ];
  const cols = ["#", "Código", "Producto / Descripción", "Cantidad", "Precio unit.", "Moneda", "Subtotal"];
  const body = [];
  const bandRows = [];
  let n = 0;
  displayLines.forEach((l) => {
    if (l.__band) { bandRows.push(head.length + 1 + body.length); body.push([l.__band]); return; }
    n += 1;
    body.push([n, l.supplier_product_code || "", l.product_name || "", num(l.final_qty), num(l.unit_cost), l.currency || cur, num(l.subtotal)]);
  });
  const total = supplierLines.reduce((s, l) => s + (l.subtotal || 0), 0);
  const foot = [[], ["", "", `${supplierLines.length} línea(s)`, "", "", "TOTAL", num(total)]];
  const notes = splitNotes(order.notes).text;
  if (notes) foot.push([], ["Observaciones", notes]);

  const ws = XLSX.utils.aoa_to_sheet([...head, cols, ...body, ...foot]);
  ws["!cols"] = [{ wch: 5 }, { wch: 16 }, { wch: 48 }, { wch: 10 }, { wch: 12 }, { wch: 8 }, { wch: 14 }];
  // Las filas de bloque ocupan todo el ancho de la tabla
  ws["!merges"] = bandRows.map((r) => ({ s: { r, c: 0 }, e: { r, c: cols.length - 1 } }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Pedido");
  XLSX.writeFile(wb, `Pedido-${orderNum}.xlsx`);
}
