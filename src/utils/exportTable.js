// Exportadores genéricos para cualquier tabla de productos (CSV, Excel y PDF) con las MISMAS columnas que se ven en pantalla.
//   spec = { title, filename (sin extensión), columns: [{ header, value: (row) => texto|número }], rows }
// Uso típico: construir `columns` con las columnas visibles de la vista y pasar las filas ya filtradas/ordenadas.
import * as XLSX from "xlsx";

const hoy = () => new Date().toISOString().slice(0, 10);
const cell = (v) => (v === null || v === undefined ? "" : v);
const texto = (v) => String(cell(v)).replace(/\s+/g, " ").trim();

function bajar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportCsv({ filename = "exportacion", columns, rows }) {
  const esc = (v) => { const t = texto(v); return /[";\n,]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const lines = [columns.map(c => esc(c.header)).join(",")];
  for (const r of rows) lines.push(columns.map(c => esc(c.value(r))).join(","));
  bajar(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${filename}_${hoy()}.csv`);
}

export function exportXlsx({ filename = "exportacion", title = "Datos", columns, rows }) {
  const data = rows.map(r => Object.fromEntries(columns.map(c => [c.header, cell(c.value(r))])));
  const ws = XLSX.utils.json_to_sheet(data, { header: columns.map(c => c.header) });
  ws["!cols"] = columns.map(c => ({ wch: Math.min(40, Math.max(10, String(c.header).length + 2)) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, String(title).slice(0, 31) || "Datos");
  XLSX.writeFile(wb, `${filename}_${hoy()}.xlsx`);
}

export async function exportPdf({ filename = "exportacion", title = "Exportación", columns, rows }) {
  const { default: jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const mL = 8, mT = 14, rowH = 5.5, headH = 6.5;
  const usable = W - mL * 2;
  // Ancho por columna proporcional al texto más largo (con topes) para que quepan en la hoja
  const largo = columns.map(c => Math.min(40, Math.max(String(c.header).length, ...rows.slice(0, 80).map(r => texto(c.value(r)).length)) + 1));
  const suma = largo.reduce((a, b) => a + b, 0) || 1;
  const ancho = largo.map(l => (l / suma) * usable);
  const fit = (t, w) => { const max = Math.max(2, Math.floor(w / 1.45)); const s = texto(t); return s.length > max ? s.slice(0, max - 1) + "…" : s; };

  let y = mT;
  const cabecera = () => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text(title, mL, 9);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.text(`${rows.length} filas · ${hoy()}`, W - mL, 9, { align: "right" });
    doc.setFillColor(52, 73, 94); doc.rect(mL, mT, usable, headH, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(6.5);
    let x = mL; columns.forEach((c, i) => { doc.text(fit(c.header, ancho[i]), x + 1, mT + 4.3); x += ancho[i]; });
    doc.setTextColor(0, 0, 0); doc.setFont("helvetica", "normal");
    y = mT + headH;
  };
  cabecera();
  rows.forEach((r, n) => {
    if (y + rowH > H - 8) { doc.addPage(); cabecera(); }
    if (n % 2) { doc.setFillColor(244, 246, 248); doc.rect(mL, y, usable, rowH, "F"); }
    let x = mL; doc.setFontSize(6.5);
    columns.forEach((c, i) => { doc.text(fit(c.value(r), ancho[i]), x + 1, y + 3.8); x += ancho[i]; });
    y += rowH;
  });
  doc.save(`${filename}_${hoy()}.pdf`);
}
