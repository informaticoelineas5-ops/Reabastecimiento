// «Pedir ampliación al proveedor»: Excel con los productos nuevos que trajo su oferta y la cantidad que queremos de cada uno.
import * as XLSX from "xlsx";
import { format } from "date-fns";

const num = (v) => (v == null || isNaN(Number(v)) ? 0 : Math.round(Number(v) * 100) / 100);

/** `lines`: [{ supplier_product_code, product_name, qty, unit_price }] */
export function generateAmpliacionExcel(quote, lines) {
  const cur = quote.currency || "";
  const head = [
    ["AMPLIACIÓN DE PEDIDO"],
    ["Proveedor", quote.supplier_name ?? ""],
    ["Sobre su oferta", quote.code ?? ""],
    ["Fecha", format(new Date(), "dd/MM/yyyy")],
    ["Moneda", cur],
    [],
    ["Además de lo ya ofertado, queremos comprar estos productos de su oferta. Por favor, confirme cantidades y precios."],
    [],
  ];
  const cols = ["#", "Código", "Producto", "Cantidad que queremos", "Precio ofertado", "Subtotal"];
  let total = 0;
  const body = lines.map((l, i) => {
    const sub = num(l.qty) * num(l.unit_price);
    total += sub;
    return [i + 1, l.supplier_product_code ?? "", l.product_name ?? "", num(l.qty), num(l.unit_price), num(sub)];
  });
  const ws = XLSX.utils.aoa_to_sheet([...head, cols, ...body, [], ["", "", "", "", "Total", num(total)]]);
  ws["!cols"] = [{ wch: 5 }, { wch: 16 }, { wch: 48 }, { wch: 20 }, { wch: 16 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Ampliación");
  XLSX.writeFile(wb, `Ampliacion-${quote.code ?? "oferta"}.xlsx`);
}
