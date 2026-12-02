import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { friendlyError } from "@/utils/apiErrors";
import { parseNumeric } from "@/utils/offerParsing";
import { Plus, Trash2, X, CheckCircle2 } from "lucide-react";
import { compareItems } from "@/components/procurement/OfferImporter";
import OfferUpdateSummaryModal from "@/components/procurement/OfferUpdateSummaryModal";
import { runThrottled } from "@/utils/throttledWrites";

/**
 * Entrada manual de productos DENTRO de una oferta ya creada (alternativa a importar un archivo):
 * para ofertas que llegan por foto, chat o correo. Crea SupplierOfferItem como el importador y actualiza los totales.
 * Campos opcionales: los del importador (categoría, descripción, vigencia, notas) o campos libres propios;
 * estos últimos se guardan dentro de `notes` del ítem («Etiqueta: valor») porque el servidor no admite claves extra.
 */

const EXTRA_BUILTIN = [
  { key: "format",               label: "Categoría / Formato", type: "text" },
  { key: "supplier_description", label: "Marca / Descripción", type: "text" },
  { key: "valid_until",          label: "Vigencia del precio", type: "date" },
  { key: "notes",                label: "Notas",               type: "text" },
];
const MONEDAS = ["USD", "EUR", "CUP", "MLC", "GBP", "CAD"];
const emptyRow = () => ({ code: "", name: "", price: "", unit: "", pack: "", min: "", avail: "", extra: {} });
const CELL = "h-8 text-xs px-2";

export default function ManualItemsForm({ offer, onSaved }) {
  const queryClient = useQueryClient();

  const [currency, setCurrency] = useState(offer?.currency || "USD");
  const [rows, setRows] = useState([emptyRow(), emptyRow(), emptyRow()]);
  const [extraCols, setExtraCols] = useState([]);        // [{ key, label, type, custom }]
  const [newField, setNewField] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);          // resultado del último guardado (mismo resumen que la importación de archivo)
  const [summaryOpen, setSummaryOpen] = useState(false);

  const setCell = (i, k, v) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const setExtra = (i, k, v) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, extra: { ...r.extra, [k]: v } } : r)));
  const addCol = (col) => { if (!extraCols.some(c => c.key === col.key)) setExtraCols(cs => [...cs, col]); };
  const addCustom = () => {
    const label = newField.trim();
    if (!label) return;
    addCol({ key: `custom:${label}`, label, type: "text", custom: true });
    setNewField("");
  };
  const availableBuiltin = EXTRA_BUILTIN.filter(b => !extraCols.some(c => c.key === b.key));
  const filled = useMemo(() => rows.filter(r => r.name.trim() || r.code.trim() || String(r.price).trim()), [rows]);

  const buildItem = (r, idx) => {
    const price = parseNumeric(r.price);
    const item = {
      offer_id: offer.id, row_number: idx + 1, is_valid: true, currency,
      supplier_product_name: r.name.trim(), offered_cost: price,
      min_qty: parseNumeric(r.min) > 0 ? parseNumeric(r.min) : 1,
      pack_multiple: parseNumeric(r.pack) > 0 ? parseNumeric(r.pack) : 1,
    };
    if (r.code.trim()) item.supplier_product_code = r.code.trim();
    if (r.unit.trim()) item.unit = r.unit.trim();
    if (String(r.avail).trim() !== "") { const a = parseNumeric(r.avail); if (!isNaN(a)) item.availability = a; }
    const notes = [];
    for (const c of extraCols) {
      const v = String(r.extra[c.key] ?? "").trim();
      if (!v) continue;
      if (c.custom) notes.push(`${c.label}: ${v}`);
      else if (c.key === "notes") notes.push(v);
      else item[c.key] = v;
    }
    if (notes.length) item.notes = notes.join(" · ");
    return item;
  };

  const handleSave = async () => {
    setError("");
    if (!filled.length) { setError("Agrega al menos un producto."); return; }
    const bad = filled.findIndex(r => !r.name.trim() || String(r.price).trim() === "" || !(parseNumeric(r.price) >= 0));
    if (bad >= 0) { setError(`La fila ${rows.indexOf(filled[bad]) + 1} necesita nombre y precio.`); return; }

    setSaving(true);
    try {
      let currentUser = null;
      try { currentUser = await base44.auth.me(); } catch { /* sin usuario */ }
      const importedBy = currentUser?.email || currentUser?.full_name || null;

      const nuevos = filled.map(buildItem);
      // Igual que al importar un archivo: se compara con lo que ya tiene la oferta (mismo código, o mismo nombre si no hay código)
      let existing = [];
      for (let offset = 0; ; offset += 200) {
        const { data, total } = await base44.entities.SupplierOfferItem.filterPaginated({ offer_id: offer.id }, { limit: 200, offset, orderBy: "row_number" });
        existing = existing.concat(data ?? []);
        if ((data?.length ?? 0) < 200 || existing.length >= (total ?? Infinity)) break;
      }
      const { toInsert, toUpdate, unchanged } = compareItems(existing, nuevos);
      const maxRow = existing.reduce((m, i) => Math.max(m, i.row_number || 0), 0);
      toInsert.forEach((it, i) => { it.offer_id = offer.id; it.row_number = maxRow + i + 1; });
      for (let i = 0; i < toInsert.length; i += 200) await base44.entities.SupplierOfferItem.bulkCreate(toInsert.slice(i, i + 200));
      await runThrottled(toUpdate.map(u => () => base44.entities.SupplierOfferItem.update(u.id, u.changes)));
      const cambios = toUpdate.filter(u => u.changes.offered_cost !== undefined && u.changes.offered_cost !== u.oldItem.offered_cost)
        .map(u => ({ offer_item_id: u.id, old_cost: u.oldItem.offered_cost ?? null, new_cost: u.changes.offered_cost, imported_by: importedBy, source_file: "Entrada manual" }));
      if (cambios.length) { try { await base44.entities.OfferItemPriceHistory.bulkCreate(cambios); } catch (e) { console.warn("[entrada manual] historial de precios:", e.message); } }

      const total = existing.length + toInsert.length;
      await base44.entities.SupplierOffer.update(offer.id, { total_rows: total, valid_rows: total, invalid_rows: 0 });
      await queryClient.invalidateQueries({ queryKey: ["offer-items-all", offer.id] });
      await queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });
      setSummary({ inserted: toInsert, updated: toUpdate, unchanged: unchanged.length, notInNew: [], totalExtracted: nuevos.length, invalidRows: 0, sections: 0, noPrice: 0 });
      setSummaryOpen(true);
      onSaved?.();
    } catch (err) {
      setError(friendlyError(err, "guardar los productos"));
    } finally {
      setSaving(false);
    }
  };

  if (summary) {
    return (
      <>
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-success font-semibold"><CheckCircle2 size={18} /> Catálogo actualizado correctamente</div>
          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            <div className="bg-info/10 border border-info/25 rounded-lg p-3"><p className="text-xl font-bold text-info">{summary.inserted.length}</p><p className="text-xs text-info">Nuevos</p></div>
            <div className="bg-warning/10 border border-warning/25 rounded-lg p-3"><p className="text-xl font-bold text-warning">{summary.updated.length}</p><p className="text-xs text-warning">Actualizados</p></div>
            <div className="bg-muted border border-border rounded-lg p-3"><p className="text-xl font-bold text-muted-foreground">{summary.unchanged}</p><p className="text-xs text-muted-foreground">Sin cambios</p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setSummaryOpen(true)}>Ver detalle completo</Button>
            <Button variant="outline" size="sm" onClick={() => { setSummary(null); setRows([emptyRow(), emptyRow(), emptyRow()]); setExtraCols([]); }}>Agregar más productos</Button>
          </div>
        </div>
        <OfferUpdateSummaryModal open={summaryOpen} onClose={() => setSummaryOpen(false)} summary={summary} />
      </>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Para catálogos o listas que te llegan por foto, chat o correo: teclea aquí los productos en vez de importar un archivo. Los campos con * son obligatorios.</p>

      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-muted-foreground">Moneda de los precios</label>
        <select value={currency} onChange={e => setCurrency(e.target.value)} className="h-8 text-xs border border-input rounded-md px-2 bg-background">
          {[...new Set([currency, ...MONEDAS])].map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="border border-border rounded-lg overflow-auto max-h-[46vh]">
        <table className="w-full text-xs">
          <thead className="bg-muted sticky top-0 z-10">
            <tr className="text-left text-muted-foreground">
              <th className="px-2 py-1.5 w-8">#</th>
              <th className="px-2 py-1.5 min-w-[90px]">Código</th>
              <th className="px-2 py-1.5 min-w-[200px]">Producto *</th>
              <th className="px-2 py-1.5 w-24">Precio *</th>
              <th className="px-2 py-1.5 w-20">Unidad</th>
              <th className="px-2 py-1.5 w-20" title="Unidades por caja / múltiplo de compra">Múltiplo</th>
              <th className="px-2 py-1.5 w-20">Mín.</th>
              <th className="px-2 py-1.5 w-24">Disponible</th>
              {extraCols.map(c => (
                <th key={c.key} className="px-2 py-1.5 min-w-[130px]">
                  <span className="inline-flex items-center gap-1">{c.label}
                    <button type="button" title="Quitar este campo" onClick={() => setExtraCols(cs => cs.filter(x => x.key !== c.key))} className="text-muted-foreground hover:text-destructive"><X size={11} /></button>
                  </span>
                </th>
              ))}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-border/50">
                <td className="px-2 text-muted-foreground">{i + 1}</td>
                <td className="px-1 py-1"><Input className={CELL} value={r.code} onChange={e => setCell(i, "code", e.target.value)} /></td>
                <td className="px-1 py-1"><Input className={CELL} value={r.name} onChange={e => setCell(i, "name", e.target.value)} /></td>
                <td className="px-1 py-1"><Input className={CELL} inputMode="decimal" value={r.price} onChange={e => setCell(i, "price", e.target.value)} /></td>
                <td className="px-1 py-1"><Input className={CELL} value={r.unit} onChange={e => setCell(i, "unit", e.target.value)} /></td>
                <td className="px-1 py-1"><Input className={CELL} inputMode="numeric" value={r.pack} onChange={e => setCell(i, "pack", e.target.value)} placeholder="1" /></td>
                <td className="px-1 py-1"><Input className={CELL} inputMode="numeric" value={r.min} onChange={e => setCell(i, "min", e.target.value)} placeholder="1" /></td>
                <td className="px-1 py-1"><Input className={CELL} inputMode="numeric" value={r.avail} onChange={e => setCell(i, "avail", e.target.value)} /></td>
                {extraCols.map(c => (
                  <td key={c.key} className="px-1 py-1"><Input className={CELL} type={c.type === "date" ? "date" : "text"} value={r.extra[c.key] ?? ""} onChange={e => setExtra(i, c.key, e.target.value)} /></td>
                ))}
                <td className="px-1">
                  <button type="button" title="Quitar fila" disabled={rows.length === 1} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive disabled:opacity-30"><Trash2 size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setRows(rs => [...rs, emptyRow()])}><Plus size={13} className="mr-1" /> Agregar fila</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setRows(rs => [...rs, ...Array(5).fill(0).map(emptyRow)])}>+5 filas</Button>
        <span className="text-xs text-muted-foreground ml-1">Campo extra:</span>
        {availableBuiltin.map(b => (
          <Button key={b.key} type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => addCol(b)}><Plus size={11} className="mr-1" />{b.label}</Button>
        ))}
        <div className="flex items-center gap-1">
          <Input className="h-7 text-xs w-36" placeholder="Otro campo…" value={newField} onChange={e => setNewField(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }} />
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={addCustom} disabled={!newField.trim()}><Plus size={11} /></Button>
        </div>
      </div>
      {extraCols.some(c => c.custom) && <p className="text-[11px] text-muted-foreground">Los campos propios se guardan dentro de las notas de cada producto («Etiqueta: valor»).</p>}
      {error && <p className="text-sm text-destructive rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2">{error}</p>}

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
        <span className="text-xs text-muted-foreground">{filled.length} producto(s) con datos</span>
        <Button size="sm" onClick={handleSave} disabled={saving || !filled.length}>{saving ? "Guardando…" : "Guardar productos"}</Button>
      </div>
    </div>
  );
}
