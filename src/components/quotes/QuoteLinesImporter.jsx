import React, { useRef, useState } from "react";
import { parsePdfToRows } from "@/utils/pdfParser";
import { readSpreadsheetFile } from "@/utils/spreadsheet";
import { NONE, detectCol, detectHeaderRow } from "@/utils/offerParsing";
import { addQuoteItems } from "@/api/quotesClient";
import { friendlyError } from "@/utils/apiErrors";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Upload, FileText, AlertCircle, CheckCircle2, Layers, ArrowRight } from "lucide-react";

// Columnas que se leen del archivo de la Oferta (Excel, CSV o PDF del proveedor)
const FIELDS = [
  { key: "code",  label: "Código del producto", required: false, candidates: ["codigo", "código", "code", "cod", "sku", "ref", "codigo prov", "código prov"] },
  { key: "name",  label: "Nombre del producto", required: false, candidates: ["nombre", "producto", "name", "product", "descripcion", "descripción", "articulo", "artículo"] },
  { key: "qty",   label: "Cantidad ofertada",   required: true,  candidates: ["cantidad ofertada", "cantidad confirmada", "cant confirmada", "confirmado", "cantidad", "cant", "qty", "unidades", "disponible"] },
  { key: "price", label: "Precio unitario",     required: false, candidates: ["precio unitario", "precio unit", "precio", "price", "unit price", "p.unit", "costo", "valor"] },
  { key: "unit",  label: "Unidad",              required: false, candidates: ["unidad", "um", "u/m", "unit", "medida"] },
];
const num = (v) => { const n = parseFloat(String(v ?? "").replace(/\s/g, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, "")); return isNaN(n) ? null : n; };
const low = (v) => String(v ?? "").trim().toLowerCase();

/** Empareja cada fila con una línea del pedido: código interno → código del proveedor → nombre exacto → nombre parcial. */
function matchRows(rows, orderItems) {
  const byInternal = new Map(), bySupplier = new Map(), byName = new Map();
  for (const it of orderItems) {
    if (it.internal_product_code) byInternal.set(low(it.internal_product_code), it);
    if (it.supplier_product_code) bySupplier.set(low(it.supplier_product_code), it);
    const n = low(it.supplier_product_name || it.product_name);
    if (n) byName.set(n, it);
  }
  const used = new Set();
  return rows.map(r => {
    const c = low(r.code), n = low(r.name);
    let m = null, how = "none";
    const tryIt = (it, h) => { if (!m && it && !used.has(it.id)) { m = it; how = h; } };
    if (c) { tryIt(byInternal.get(c), "code"); tryIt(bySupplier.get(c), "code"); }
    if (n) tryIt(byName.get(n), "name");
    if (!m && n.length >= 6) for (const [k, it] of byName) { if (!used.has(it.id) && (k.includes(n.slice(0, 15)) || n.includes(k.slice(0, 15)))) { m = it; how = "fuzzy"; break; } }
    if (m) used.add(m.id);
    return { ...r, orderItem: m, how };
  });
}

/**
 * Importa las líneas de una OFERTA desde el archivo del proveedor. Si la oferta responde a un pedido, cada fila se
 * empareja con su línea del pedido (para la comparación); las que no casan entran igual como «añadidas por el proveedor».
 */
export default function QuoteLinesImporter({ quote, orderItems = [], hasLines = false, linesAreOrderCopy = false, onImported }) {
  const [file, setFile] = useState(null);
  const [sheetsData, setSheetsData] = useState([]);
  const [allRows, setAllRows] = useState([]);
  const [hIdx, setHIdx] = useState(0);
  const [headers, setHeaders] = useState([]);
  const [colMap, setColMap] = useState({});
  const [rows, setRows] = useState([]);
  const [step, setStep] = useState("upload");   // upload | sheet | map | preview | done
  const [replace, setReplace] = useState(true);   // lo normal: el archivo ES la oferta y sustituye lo que hubiera
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef();

  const applyHeader = (rs, i) => {
    const hd = (rs[i] ?? []).map(h => String(h ?? "").trim());
    setHeaders(hd);
    setColMap(Object.fromEntries(FIELDS.map(f => { const ix = detectCol(hd, f.candidates); return [f.key, ix >= 0 ? ix : NONE]; })));
  };
  const loadRows = (rs) => {
    if (rs.length < 2) { setError("No se encontraron filas de datos."); return; }
    const i = detectHeaderRow(rs);
    setAllRows(rs); setHIdx(i); applyHeader(rs, i); setStep("map");
  };

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f); setError(null);
    try {
      if (f.name.toLowerCase().endsWith(".pdf")) loadRows(await parsePdfToRows(await f.arrayBuffer()));
      else {
        const { sheets } = await readSpreadsheetFile(f);
        setSheetsData(sheets);
        if (sheets.length === 1) loadRows(sheets[0].rows ?? []); else setStep("sheet");
      }
    } catch (err) { setError(`No se pudo leer el archivo: ${err.message}`); }
  };

  const moveHeader = (d) => { const i = Math.max(0, Math.min(allRows.length - 2, hIdx + d)); setHIdx(i); applyHeader(allRows, i); };
  const col = (r, k) => (colMap[k] !== NONE && colMap[k] !== undefined ? r[colMap[k]] : "");

  const preview = () => {
    const parsed = allRows.slice(hIdx + 1).filter(r => r.some(c => c !== "" && c != null)).map(r => ({
      code: String(col(r, "code") ?? "").trim(), name: String(col(r, "name") ?? "").trim(),
      qty: num(col(r, "qty")), price: num(col(r, "price")), unit: String(col(r, "unit") ?? "").trim(),
    })).filter(r => r.qty != null && (r.code || r.name));
    setRows(matchRows(parsed, orderItems));
    setStep("preview");
  };

  const save = async () => {
    setSaving(true); setError(null);
    try {
      await addQuoteItems(quote.id, rows.map(r => ({
        purchase_order_item_id: r.orderItem?.id ?? null,
        internal_product_code: r.orderItem?.internal_product_code ?? null,
        supplier_product_code: r.code || r.orderItem?.supplier_product_code || null,
        product_name: r.name || r.orderItem?.supplier_product_name || r.orderItem?.product_name || r.code,
        unit: r.unit || r.orderItem?.unit || "u",
        offered_qty: r.qty, unit_price: r.price ?? Number(r.orderItem?.unit_cost ?? 0), currency: quote.currency,
        is_new_product: !!r.orderItem?.is_new_product,
      })), { replace: linesAreOrderCopy || replace });
      setStep("done");
      onImported?.();
    } catch (err) { setError(friendlyError(err, "guardar las líneas")); }
    finally { setSaving(false); }
  };

  if (step === "done") return (
    <div className="flex items-center gap-2 py-3 text-sm font-semibold text-success">
      <CheckCircle2 size={18} /> {rows.length} línea(s) importadas.
      <Button size="sm" variant="ghost" onClick={() => { setStep("upload"); setFile(null); setRows([]); }}>Importar otro archivo</Button>
    </div>
  );

  if (step === "upload") return (
    <div className="space-y-2">
      <button type="button" onClick={() => fileRef.current?.click()}
        className="w-full rounded-lg border-2 border-dashed border-border p-7 text-center transition-colors hover:border-primary/50">
        <Upload className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />
        <p className="text-sm font-medium">Sube el archivo de la oferta del proveedor</p>
        <p className="text-xs text-muted-foreground">Excel (.xlsx, .xls), CSV o PDF</p>
      </button>
      <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.pdf" className="hidden" onChange={handleFile} />
      {error && <p className="flex items-center gap-1.5 text-xs text-destructive"><AlertCircle size={12} />{error}</p>}
    </div>
  );

  if (step === "sheet") return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-sm"><FileText size={14} className="text-primary" /><span className="font-medium">{file?.name}</span><Badge variant="secondary">{sheetsData.length} hojas</Badge></p>
      {sheetsData.map(s => (
        <button key={s.name} type="button" onClick={() => loadRows(s.rows ?? [])}
          className="flex w-full items-center justify-between rounded-lg border border-border px-4 py-2.5 text-left text-sm hover:border-primary hover:bg-primary/5">
          <span className="flex items-center gap-2"><Layers size={13} className="text-muted-foreground" />{s.name}</span><ArrowRight size={13} className="text-muted-foreground" />
        </button>
      ))}
    </div>
  );

  if (step === "map") {
    const missing = FIELDS.some(f => f.required && (colMap[f.key] === NONE || colMap[f.key] === undefined));
    const hasId = colMap.code !== NONE || colMap.name !== NONE;
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <FileText size={14} className="text-primary" /><span className="font-medium">{file?.name}</span>
          <div className="ml-auto flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
            <span className="text-muted-foreground">Encabezados en la fila</span>
            <button type="button" aria-label="Fila anterior" onClick={() => moveHeader(-1)} className="px-1 font-bold">−</button>
            <span className="w-4 text-center font-mono font-semibold">{hIdx + 1}</span>
            <button type="button" aria-label="Fila siguiente" onClick={() => moveHeader(1)} className="px-1 font-bold">+</button>
          </div>
        </div>
        <div className="overflow-auto rounded-lg border">
          <table className="w-full text-xs"><tbody>
            {FIELDS.map(f => (
              <tr key={f.key} className="border-b last:border-0">
                <td className="w-1/2 px-3 py-2 font-medium">{f.label}{f.required && <span className="ml-1 text-destructive">*</span>}</td>
                <td className="w-1/2 px-3 py-2">
                  <select className="h-7 w-full rounded border border-input bg-background px-1.5 text-xs" value={colMap[f.key] ?? NONE}
                    onChange={e => setColMap(p => ({ ...p, [f.key]: e.target.value === NONE ? NONE : parseInt(e.target.value, 10) }))}>
                    <option value={NONE}>— No usar —</option>
                    {headers.map((h, i) => <option key={i} value={i}>{h || `Columna ${i + 1}`}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody></table>
        </div>
        {!hasId && <p className="flex items-center gap-1 text-xs text-warning"><AlertCircle size={11} />Elige al menos la columna de código o la de nombre.</p>}
        <Button className="w-full" onClick={preview} disabled={missing || !hasId}><ArrowRight size={14} className="mr-2" />Ver líneas</Button>
      </div>
    );
  }

  // preview
  const matched = rows.filter(r => r.orderItem).length;
  const notOffered = orderItems.filter(it => !rows.some(r => r.orderItem?.id === it.id));
  const hasOrder = orderItems.length > 0;
  const diffCls = (v, ped) => (ped == null || v == null || Number(v) === Number(ped) ? "" : "font-semibold text-warning");
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Comprueba que esto es lo que ofreció el proveedor. Al importar, estas líneas pasan a ser la oferta.</p>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="secondary">{rows.length} líneas en el archivo</Badge>
        {hasOrder && <Badge className="border-success/30 bg-success/10 text-success">{matched} casan con el pedido</Badge>}
        {hasOrder && rows.length - matched > 0 && <Badge variant="outline" className="border-info/40 text-info">{rows.length - matched} que no estaban en el pedido</Badge>}
        {hasOrder && notOffered.length > 0 && <Badge variant="outline" className="border-destructive/40 text-destructive">{notOffered.length} del pedido no vienen en el archivo</Badge>}
      </div>
      <div className="max-h-80 overflow-auto rounded-lg border">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-muted"><tr>
            <th className="px-3 py-2 text-left font-medium">Producto (del archivo)</th>
            {hasOrder && <th className="px-3 py-2 text-left font-medium">En el pedido</th>}
            {hasOrder && <th className="px-3 py-2 text-right font-medium">Pediste</th>}
            <th className="px-3 py-2 text-right font-medium">Ofrece</th>
            {hasOrder && <th className="px-3 py-2 text-right font-medium">Precio pedido</th>}
            <th className="px-3 py-2 text-right font-medium">Precio ofrecido</th>
          </tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const pq = r.orderItem ? Number(r.orderItem.final_qty ?? 0) : null, pp = r.orderItem ? Number(r.orderItem.unit_cost ?? 0) : null;
              return (
                <tr key={i} className="border-t">
                  <td className="px-3 py-1.5"><p className="max-w-[220px] truncate">{r.name || r.code}</p>{r.code && r.name && <p className="font-mono text-[10px] text-muted-foreground">{r.code}</p>}</td>
                  {hasOrder && <td className="px-3 py-1.5">{r.orderItem ? <span className="max-w-[200px] truncate">{r.orderItem.product_name}</span> : <span className="font-semibold text-info">No estaba en el pedido</span>}</td>}
                  {hasOrder && <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">{pq ?? "—"}</td>}
                  <td className={`px-3 py-1.5 text-right tabular-nums ${diffCls(r.qty, pq)}`}>{r.qty}</td>
                  {hasOrder && <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">{pp ?? "—"}</td>}
                  <td className={`px-3 py-1.5 text-right tabular-nums ${diffCls(r.price, pp)}`}>{r.price ?? "—"}</td>
                </tr>
              );
            })}
            {notOffered.map(it => (
              <tr key={`no-${it.id}`} className="border-t bg-destructive/5">
                <td className="px-3 py-1.5 italic text-muted-foreground">— no viene en el archivo —</td>
                <td className="px-3 py-1.5">{it.product_name}</td>
                <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">{Number(it.final_qty ?? 0)}</td>
                <td className="px-3 py-1.5 text-right font-semibold text-destructive">No ofertado</td>
                <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">{Number(it.unit_cost ?? 0)}</td>
                <td className="px-3 py-1.5 text-right text-muted-foreground">—</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasOrder && <p className="text-[11px] text-muted-foreground">En naranja, lo que cambia respecto al pedido. El pedido no se modifica: las diferencias se verán en «Pedido contra oferta».</p>}
      {hasLines && !linesAreOrderCopy && (
        <div className="space-y-1 rounded-lg border px-3 py-2 text-xs">
          <label className="flex cursor-pointer select-none items-center gap-2">
            <input type="radio" name="imp-mode" checked={replace} onChange={() => setReplace(true)} />
            <span><strong>Sustituir</strong> todas las líneas actuales de la oferta por las del archivo (lo normal)</span>
          </label>
          <label className="flex cursor-pointer select-none items-center gap-2">
            <input type="radio" name="imp-mode" checked={!replace} onChange={() => setReplace(false)} />
            <span><strong>Añadirlas</strong> a las que ya hay (si el proveedor te manda el resto en otro archivo)</span>
          </label>
        </div>
      )}
      {error && <p className="flex items-center gap-1.5 text-xs text-destructive"><AlertCircle size={12} />{error}</p>}
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => setStep("map")} disabled={saving}>← Volver</Button>
        <Button className="flex-1" onClick={save} disabled={saving || !rows.length}><CheckCircle2 size={14} className="mr-2" />{saving ? "Guardando…" : `Guardar como oferta del proveedor (${rows.length} línea${rows.length === 1 ? "" : "s"})`}</Button>
      </div>
    </div>
  );
}
