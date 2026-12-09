import React, { useState, useRef, useEffect, useMemo } from "react";
import { parsePdfToRows } from "@/utils/pdfParser";
import { readSpreadsheetFile } from "@/utils/spreadsheet";
import {
  NONE, SYSTEM_FIELDS, normalizeStr, detectHeaderRow, detectMapping, detectCurrency, buildItems,
} from "@/utils/offerParsing";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Upload, FileText, AlertCircle, CheckCircle2, Layers, ArrowRight } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import OfferUpdateSummaryModal from "@/components/procurement/OfferUpdateSummaryModal";
import { runThrottled } from "@/utils/throttledWrites";
import { friendlyError } from "@/utils/apiErrors";
import { toast } from "@/components/ui/use-toast";

const COMPARABLE_FIELDS = [
  "offered_cost", "supplier_product_name", "format",
  "availability", "supplier_description", "valid_until", "pack_multiple",
];

const NUMERIC_COMPARE = new Set(["offered_cost", "pack_multiple"]);

// ¿El valor nuevo es realmente distinto del guardado? Números con tolerancia de centavo (10 = 10.00 = "10.0")
// y fechas por día (2026-11-01 = 2026-11-01T00:00:00Z), para no marcar como «actualizado» lo que es igual.
function changed(field, nv, ov) {
  if (NUMERIC_COMPARE.has(field)) {
    const a = Number(nv), b = Number(ov);
    if (Number.isFinite(a) && Number.isFinite(b)) return Math.abs(a - b) > 0.005;
  }
  if (field === "valid_until") return String(nv ?? "").slice(0, 10) !== String(ov ?? "").slice(0, 10);
  if (typeof nv === "string" && typeof ov === "string") return nv.trim() !== ov.trim();
  return nv !== ov;
}

export function compareItems(existingItems, newItems) {
  const byCode = new Map();
  const byName = new Map();

  for (const item of existingItems) {
    const code = normalizeStr(item.supplier_product_code);
    if (code) byCode.set(code, item);
    byName.set(normalizeStr(item.supplier_product_name), item);
  }

  const toInsert = [], toUpdate = [], unchanged = [], matchedIds = new Set();

  for (const newItem of newItems) {
    const code = normalizeStr(newItem.supplier_product_code);
    const name = normalizeStr(newItem.supplier_product_name);

    // Si el item trae código, buscar SOLO por código.
    // El fallback por nombre solo aplica para items sin código (evita falsos matches
    // entre productos distintos que comparten nombre pero tienen códigos diferentes).
    let existing = code ? (byCode.get(code) ?? null) : (byName.get(name) ?? null);

    if (!existing) {
      toInsert.push(newItem);
    } else {
      matchedIds.add(existing.id);
      const changes = {};
      for (const field of COMPARABLE_FIELDS) {
        const nv = newItem[field];
        if (nv !== undefined && nv !== null && nv !== "" && changed(field, nv, existing[field])) {
          changes[field] = nv;
        }
      }
      if (Object.keys(changes).length > 0) {
        toUpdate.push({ id: existing.id, changes, oldItem: existing, newItem });
      } else {
        unchanged.push(existing);
      }
    }
  }

  const notInNew = existingItems.filter((item) => !matchedIds.has(item.id));
  return { toInsert, toUpdate, unchanged, notInNew };
}

// ── Varias hojas en una sola oferta ─────────────────────────────────────────────────────────────
// Cada hoja se interpreta con SU PROPIA fila de encabezados y mapeo de columnas (pueden ser distintos entre hojas).
// Una hoja es «ok» si se encontraron nombre y precio y salió al menos un producto; si no, queda «duda» y NO se importa
// hasta que el usuario ajuste sus columnas. El nombre de la hoja pasa a `format` de cada ítem que no traiga el suyo.
function evaluarHoja(p) {
  const faltan = SYSTEM_FIELDS.filter((f) => f.required && (p.colMap[f.key] === NONE || p.colMap[f.key] === undefined));
  if (faltan.length) {
    return { ...p, status: "duda", reason: `No se encontró la columna de: ${faltan.map((f) => f.label).join(", ")}.`, items: [], stats: null, include: false };
  }
  const { items, stats } = buildItems(p.rows, p.headerIdx, p.colMap, { currency: p.currency, useSections: p.useSections, includeNoPrice: p.includeNoPrice });
  if (!items.length) {
    return { ...p, status: "duda", reason: "Con las columnas detectadas no se encontró ningún producto.", items: [], stats, include: false };
  }
  return { ...p, status: "ok", reason: null, items: items.map((it) => (it.format ? it : { ...it, format: p.name })), stats, include: p.include ?? true };
}

function analizarHoja(sheet, { fallbackCurrency, includeNoPrice }) {
  const rows = sheet.rows ?? [];
  if (rows.length < 2) {
    return { name: sheet.name, rows, status: "vacia", reason: "La hoja no tiene filas de datos.", items: [], stats: null, include: false };
  }
  const headerIdx = detectHeaderRow(rows);
  const headers = (rows[headerIdx] ?? []).map((h) => (h || "").toString().trim());
  const colMap = detectMapping(headers);
  const cur = detectCurrency(rows, headerIdx, colMap.offered_cost);
  return evaluarHoja({
    name: sheet.name, rows, headerIdx, headers, colMap,
    currency: cur?.code ?? fallbackCurrency, currencyFrom: cur?.from ?? null,
    useSections: true, includeNoPrice,
  });
}

// Junta los ítems de las hojas incluidas. Código de proveedor repetido ENTRE hojas → se queda la primera aparición.
function combinarPlan(plan) {
  const stats = { filas: 0, productos: 0, secciones: 0, sinPrecio: 0, sinNombre: 0, repetidos: 0, ignoradas: 0 };
  const seen = new Set();
  const items = [];
  const porHoja = {};
  for (const h of plan) {
    if (h.status !== "ok" || !h.include) continue;
    stats.filas += h.stats.filas; stats.secciones += h.stats.secciones; stats.sinPrecio += h.stats.sinPrecio;
    stats.sinNombre += h.stats.sinNombre; stats.ignoradas += h.stats.ignoradas; stats.repetidos += h.stats.repetidos;
    let entre = 0, aportados = 0;
    for (const it of h.items) {
      const code = normalizeStr(it.supplier_product_code);
      if (code) {
        if (seen.has(code)) { entre++; stats.repetidos++; continue; }
        seen.add(code);
      }
      items.push(it); aportados++;
    }
    porHoja[h.name] = { aportados, entre };
  }
  stats.productos = items.length;
  return { items, stats, porHoja };
}

export default function OfferImporter({ offer, onImported, onSummaryClosed }) {
  const [sheetsData, setSheetsData] = useState([]);   // hojas del archivo: [{ name, rows }]
  const [file, setFile] = useState(null);
  const [sheets, setSheets] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState(null);
  const [allRows, setAllRows] = useState([]);      // todas las filas del sheet
  const [headerRowIdx, setHeaderRowIdx] = useState(0); // índice de fila de encabezados
  const [headers, setHeaders] = useState([]);
  const [preview, setPreview] = useState([]);
  const [colMap, setColMap] = useState({});
  const [currency, setCurrency] = useState(offer?.default_currency || "USD");
  const [currencyTouched, setCurrencyTouched] = useState(false);   // el usuario eligió la moneda a mano
  const [useSections, setUseSections] = useState(true);            // filas de una sola celda = título de sección
  const [includeNoPrice, setIncludeNoPrice] = useState(false);     // importar también los productos sin precio
  const [step, setStep] = useState("upload"); // upload | sheet | multi | map | confirm
  const [sheetChecks, setSheetChecks] = useState({});     // hojas marcadas para importar juntas: { nombre: true|false }
  const [multiPlan, setMultiPlan] = useState(null);       // interpretación de cada hoja cuando se importan varias a la vez
  const [multiEditing, setMultiEditing] = useState(null);  // hoja cuyas columnas se están ajustando a mano
  const [multiNoPrice, setMultiNoPrice] = useState(false); // importar también productos sin precio (todas las hojas)
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [updateSummary, setUpdateSummary] = useState(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef();
  const queryClient = useQueryClient();

  const handleFile = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    setFile(f);
    setError(null);
    setDone(false);
    setUpdateSummary(null);
    setMultiPlan(null);
    setMultiEditing(null);

    if (f.name.toLowerCase().endsWith('.pdf')) {
      // ── PDF path ──
      try {
        const buffer = await f.arrayBuffer();
        const rows   = await parsePdfToRows(buffer);
        if (rows.length < 2) { setError("No se detectaron filas en el PDF. Verifica que no esté escaneado."); return; }
        setAllRows(rows);
        const hIdx = detectHeaderRow(rows);
        setHeaderRowIdx(hIdx);
        applyHeaderRow(rows, hIdx);
        setSelectedSheet("PDF");
        setSheetsData([]);
        setStep("map");
      } catch (err) {
        setError(`Error al leer el PDF: ${err.message}`);
      }
    } else {
      // ── Excel / CSV / ODS path ──
      try {
        const { sheets: sh } = await readSpreadsheetFile(f);
        setSheetsData(sh);
        setSheets(sh.map((x) => x.name));
        setSheetChecks(Object.fromEntries(sh.map((x) => [x.name, (x.rows?.length ?? 0) >= 2])));   // por defecto todas, salvo las vacías
        if (sh.length === 1) loadSheet(sh, sh[0].name);
        else setStep("sheet");
      } catch (err) {
        setError(`No se pudo leer el archivo: ${err.message}`);
      }
    }
  };

  const applyHeaderRow = (rows, hIdx) => {
    const hdrs = rows[hIdx].map((h) => (h || "").toString().trim());
    setHeaders(hdrs);
    setPreview(rows.slice(hIdx + 1, hIdx + 21));
    setColMap(detectMapping(hdrs));
  };

  // La moneda se deduce del encabezado de la columna de precio ("PRECIO USD", "VENTA EUROS"…) salvo que el usuario la elija
  const detectedCurrency = useMemo(
    () => detectCurrency(allRows, headerRowIdx, colMap.offered_cost),
    [allRows, headerRowIdx, colMap.offered_cost]);
  useEffect(() => {
    if (!currencyTouched) setCurrency(detectedCurrency?.code ?? offer?.default_currency ?? "USD");
  }, [detectedCurrency, currencyTouched, offer?.default_currency]);

  const loadSheet = (sheetsArr, sheetName) => {
    setSelectedSheet(sheetName);
    setCurrencyTouched(false);
    const rows = sheetsArr.find((x) => x.name === sheetName)?.rows ?? [];
    if (rows.length < 2) { setError("La hoja seleccionada no tiene filas de datos."); return; }
    setAllRows(rows);
    const hIdx = detectHeaderRow(rows);
    setHeaderRowIdx(hIdx);
    applyHeaderRow(rows, hIdx);
    setStep("map");
  };

  const handleHeaderRowChange = (delta) => {
    const newIdx = Math.max(0, Math.min(allRows.length - 2, headerRowIdx + delta));
    setHeaderRowIdx(newIdx);
    applyHeaderRow(allRows, newIdx);
  };

  const handleSheetSelect = (sheetName) => {
    setMultiPlan(null);
    setMultiEditing(null);
    loadSheet(sheetsData, sheetName);
  };

  // ── Varias hojas: interpretar cada una y pasar a la pantalla de confirmación ──
  const marcadas = sheetsData.filter((x) => sheetChecks[x.name]);
  const startMulti = (noPrice = multiNoPrice) => {
    const fallbackCurrency = offer?.default_currency || "USD";
    setError(null);
    setMultiPlan(marcadas.map((sh) => analizarHoja(sh, { fallbackCurrency, includeNoPrice: noPrice })));
    setStep("multi");
  };
  const toggleMultiNoPrice = (v) => {
    setMultiNoPrice(v);
    setMultiPlan((plan) => plan.map((h) => (h.status === "vacia" ? h : evaluarHoja({ ...h, includeNoPrice: v, include: h.include }))));
  };
  const toggleMultiInclude = (name) => setMultiPlan((plan) => plan.map((h) => (h.name === name && h.status === "ok" ? { ...h, include: !h.include } : h)));
  const editSheetMapping = (name) => {
    const h = multiPlan.find((x) => x.name === name);
    if (!h) return;
    setSelectedSheet(h.name);
    setAllRows(h.rows);
    setHeaderRowIdx(h.headerIdx ?? 0);
    setHeaders(h.headers ?? []);
    setPreview(h.rows.slice((h.headerIdx ?? 0) + 1, (h.headerIdx ?? 0) + 21));
    setColMap(h.colMap ?? {});
    setCurrency(h.currency);
    setCurrencyTouched(true);
    setUseSections(h.useSections ?? true);
    setIncludeNoPrice(h.includeNoPrice ?? false);
    setMultiEditing(name);
    setStep("map");
  };
  const saveSheetMapping = () => {
    const ev = evaluarHoja({ name: multiEditing, rows: allRows, headerIdx: headerRowIdx, headers, colMap, currency, useSections, includeNoPrice, include: true });
    setMultiPlan((plan) => plan.map((h) => (h.name === multiEditing ? ev : h)));
    setMultiEditing(null);
    setStep("multi");
  };
  const combinado = useMemo(() => (multiPlan ? combinarPlan(multiPlan) : null), [multiPlan]);

  // Qué se va a importar, calculado con las columnas y opciones actuales
  const analysis = useMemo(
    () => (step === "map" && allRows.length ? buildItems(allRows, headerRowIdx, colMap, { currency, useSections, includeNoPrice }).stats : null),
    [step, allRows, headerRowIdx, colMap, currency, useSections, includeNoPrice]);

  const handleImport = async () => {
    setImporting(true);
    setError(null);
    setProgress(5);
    try {
      await doImport();
    } catch (err) {
      // Cualquier fallo se muestra con su causa y la pantalla vuelve a quedar usable.
      // Reimportar el mismo archivo es seguro: solo se aplica lo que faltó.
      setProgress(0);
      setImporting(false);
      const msg = friendlyError(err, "importar la lista de precios");
      setError(`${msg} Si la importación quedó a medias, vuelve a importar el mismo archivo: solo se aplicará lo que faltó.`);
      toast({ title: "No se pudo importar la lista de precios", description: friendlyError(err), variant: "destructive" });
    }
  };

  const doImport = async () => {

    // Obtener usuario actual para registrar quién importó
    let currentUser = null;
    try { currentUser = await base44.auth.me(); } catch (_) {}
    const importedBy = currentUser?.email || currentUser?.full_name || null;

    setProgress(15);

    // Interpretación de las filas (títulos de sección → categoría, sin precio, moneda, fechas…)
    const { items: dedupedItems, stats } = (step === "multi" && multiPlan)
      ? combinarPlan(multiPlan)
      : buildItems(allRows, headerRowIdx, colMap, { currency, useSections, includeNoPrice });
    const invalidRows = stats.sinNombre + stats.ignoradas;
    if (!dedupedItems.length) {
      setImporting(false);
      setError("No se encontró ningún producto para importar con las columnas elegidas.");
      return;
    }

    setProgress(25);

    // Traer TODOS los items existentes de esta oferta, página a página, desde la API de REAB
    // (máximo 200 por página; se ordena por row_number para que la paginación sea estable)
    let existingItems = [];
    {
      const PAGE = 200;
      let offset = 0;
      while (true) {
        const { data, total } = await base44.entities.SupplierOfferItem.filterPaginated(
          { offer_id: offer.id },
          { limit: PAGE, offset, orderBy: "row_number" },
        );
        existingItems = existingItems.concat(data ?? []);
        offset += PAGE;
        if ((data?.length ?? 0) < PAGE || existingItems.length >= (total ?? Infinity)) break;
      }
    }
    setProgress(40);

    // Comparar y categorizar
    const { toInsert, toUpdate, unchanged, notInNew } = compareItems(existingItems, dedupedItems);
    setProgress(50);

    // Asignar row_number a los nuevos items (usar reduce para evitar stack overflow con arrays grandes)
    const maxRowNum = existingItems.reduce((m, i) => Math.max(m, i.row_number || 0), 0);
    toInsert.forEach((item, idx) => {
      item.offer_id = offer.id;
      item.row_number = maxRowNum + idx + 1;
    });

    // Insertar nuevos en lotes (el endpoint masivo acepta hasta 500 y cuenta como una sola escritura)
    const BATCH = 200;
    for (let i = 0; i < toInsert.length; i += BATCH) {
      await base44.entities.SupplierOfferItem.bulkCreate(toInsert.slice(i, i + BATCH));
      setProgress(50 + Math.round((Math.min(i + BATCH, toInsert.length) / Math.max(toInsert.length + toUpdate.length, 1)) * 35));
    }

    // Actualizar los modificados: no existe PATCH masivo, así que va una petición por producto, a un ritmo que
    // respeta el límite de la API (120 escrituras/min) y reintentando solo si el servidor pide esperar
    await runThrottled(
      toUpdate.map((u) => () => base44.entities.SupplierOfferItem.update(u.id, u.changes)),
      { onProgress: (done) => setProgress(50 + Math.round(((toInsert.length + done) / Math.max(toInsert.length + toUpdate.length, 1)) * 35)) },
    );

    // Insertar historial de precios para los items cuyo costo cambió
    const priceChanges = toUpdate
      .filter((u) => u.changes.offered_cost !== undefined && u.changes.offered_cost !== u.oldItem.offered_cost)
      .map((u) => ({
        offer_item_id: u.id,
        old_cost: u.oldItem.offered_cost ?? null,
        new_cost: u.changes.offered_cost,
        imported_by: importedBy,
        source_file: file?.name || null,
      }));

    // El historial de precios es secundario: si no se puede guardar (p. ej. el rol no tiene permiso
    // de escritura en ese recurso) la importación de la oferta no debe fallar.
    if (priceChanges.length > 0) {
      try {
        await base44.entities.OfferItemPriceHistory.bulkCreate(priceChanges);
      } catch (err) {
        console.warn("[importación] no se pudo guardar el historial de precios:", err.message);
      }
    }

    setProgress(90);

    const totalItems = existingItems.length + toInsert.length;
    await base44.entities.SupplierOffer.update(offer.id, {
      total_rows: totalItems,
      valid_rows: totalItems,
      invalid_rows: invalidRows,
      source_file_name: file.name,
    });

    setProgress(100);

    const summary = {
      inserted: toInsert,
      updated: toUpdate,
      unchanged: unchanged.length,
      notInNew,
      totalExtracted: stats.filas,
      invalidRows,
      sections: stats.secciones,
      noPrice: stats.sinPrecio,
    };
    setUpdateSummary(summary);
    setSummaryOpen(true);
    setDone(true);
    setImporting(false);

    queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });
    queryClient.invalidateQueries({ queryKey: ["offer-items-all", offer.id] });
    onImported?.();
  };

  // ── Done state ──
  if (done) {
    return (
      <>
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-success font-semibold">
            <CheckCircle2 size={18} /> Catálogo actualizado correctamente
          </div>
          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            <div className="bg-info/10 border border-info/25 rounded-lg p-3">
              <p className="text-xl font-bold text-info">{updateSummary?.inserted?.length ?? 0}</p>
              <p className="text-xs text-info">Nuevos</p>
            </div>
            <div className="bg-warning/10 border border-warning/25 rounded-lg p-3">
              <p className="text-xl font-bold text-warning">{updateSummary?.updated?.length ?? 0}</p>
              <p className="text-xs text-warning">Actualizados</p>
            </div>
            <div className="bg-muted border border-border rounded-lg p-3">
              <p className="text-xl font-bold text-muted-foreground">{updateSummary?.unchanged ?? 0}</p>
              <p className="text-xs text-muted-foreground">Sin cambios</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setSummaryOpen(true)}>
            Ver detalle completo
          </Button>
        </div>
        <OfferUpdateSummaryModal
          open={summaryOpen}
          onClose={() => { setSummaryOpen(false); onSummaryClosed?.(); }}
          summary={updateSummary}
        />
      </>
    );
  }

  // ── Step: upload ──
  if (step === "upload") {
    return (
      <div className="space-y-4">
        <div
          className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
          onClick={() => fileRef.current?.click()}
        >
          <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm font-medium">Selecciona o arrastra un archivo</p>
          <p className="text-xs text-muted-foreground">Excel (.xlsx, .xls), CSV o PDF</p>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.pdf" className="hidden" onChange={handleFile} />
        </div>
        {error && <div className="flex items-center gap-2 text-destructive text-sm"><AlertCircle size={14} />{error}</div>}
      </div>
    );
  }

  // ── Step: sheet selection ──
  if (step === "sheet") {
    const nMarcadas = marcadas.length;
    const todas = nMarcadas === sheetsData.length;
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-sm">
          <FileText size={15} className="text-primary" />
          <span className="font-medium">{file.name}</span>
          <Badge variant="secondary"><Layers size={11} className="mr-1 inline" />{sheets.length} hojas</Badge>
        </div>
        <p className="text-sm text-muted-foreground">El archivo tiene varias hojas. Puedes importarlas <strong>juntas como un solo catálogo</strong> o elegir una sola:</p>

        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
          <Button onClick={() => startMulti()} disabled={nMarcadas < 2} className="w-full" title={nMarcadas < 2 ? "Marca al menos dos hojas" : undefined}>
            <Layers size={15} className="mr-2" />
            Importar {todas ? "todas las hojas" : "las hojas marcadas"} ({nMarcadas})
          </Button>
          <p className="text-[11px] text-muted-foreground">Cada hoja se lee con sus propias columnas y se junta en un solo catálogo. Antes de importar verás un resumen por hoja.</p>
        </div>

        <div className="grid gap-2">
          {sheetsData.map((sh) => {
            const vacia = (sh.rows?.length ?? 0) < 2;
            return (
              <div key={sh.name} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border border-border ${vacia ? "opacity-50" : ""}`}>
                <input type="checkbox" className="rounded" checked={!!sheetChecks[sh.name]} disabled={vacia}
                  onChange={(e) => setSheetChecks((p) => ({ ...p, [sh.name]: e.target.checked }))} />
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Layers size={14} className="text-muted-foreground shrink-0" />
                  <span className="text-sm font-medium truncate">{sh.name}</span>
                  <span className="text-[11px] text-muted-foreground">{vacia ? "sin datos" : `${(sh.rows.length - 1).toLocaleString()} filas`}</span>
                </div>
                <button onClick={() => handleSheetSelect(sh.name)} disabled={vacia}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary disabled:pointer-events-none">
                  Usar solo esta hoja <ArrowRight size={13} />
                </button>
              </div>
            );
          })}
        </div>
        {error && <div className="flex items-center gap-2 text-destructive text-sm"><AlertCircle size={14} />{error}</div>}
      </div>
    );
  }

  // ── Step: confirmación de varias hojas ──
  if (step === "multi" && multiPlan) {
    const usables = multiPlan.filter((h) => h.status === "ok" && h.include);
    const monedas = [...new Set(usables.map((h) => h.currency))];
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <FileText size={15} className="text-primary" />
          <span className="text-sm font-medium">{file.name}</span>
          <Badge variant="secondary"><Layers size={11} className="mr-1 inline" />{multiPlan.length} hojas</Badge>
          <button onClick={() => setStep("sheet")} className="text-xs text-muted-foreground underline ml-auto">Volver a elegir hojas</button>
        </div>

        <div className="border border-border rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-muted/60 border-b border-border text-muted-foreground">
                <th className="px-2 py-2 w-8"></th>
                <th className="px-2 py-2 text-left font-medium">Hoja</th>
                <th className="px-2 py-2 text-right font-medium">Filas</th>
                <th className="px-2 py-2 text-right font-medium">Productos</th>
                <th className="px-2 py-2 text-right font-medium" title="Código de proveedor repetido: se queda la primera aparición">Repetidos</th>
                <th className="px-2 py-2 text-left font-medium">Moneda</th>
                <th className="px-2 py-2 text-left font-medium">Estado</th>
                <th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {multiPlan.map((h) => {
                const ok = h.status === "ok";
                const aporte = combinado?.porHoja?.[h.name];
                return (
                  <tr key={h.name} className={`border-b border-border/50 last:border-0 ${ok && !h.include ? "opacity-50" : ""}`}>
                    <td className="px-2 py-2">
                      <input type="checkbox" className="rounded" checked={ok && h.include} disabled={!ok} onChange={() => toggleMultiInclude(h.name)}
                        title={ok ? "Incluir o excluir esta hoja" : "Primero hay que ajustar sus columnas"} />
                    </td>
                    <td className="px-2 py-2 font-medium">{h.name}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">{h.stats ? h.stats.filas.toLocaleString() : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums font-semibold">{ok && h.include ? (aporte?.aportados ?? 0).toLocaleString() : ok ? h.items.length.toLocaleString() : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                      {ok ? ((h.stats.repetidos + (h.include ? (aporte?.entre ?? 0) : 0)) || "—") : "—"}
                    </td>
                    <td className="px-2 py-2 text-muted-foreground">{ok ? h.currency : "—"}</td>
                    <td className="px-2 py-2">
                      {ok ? (
                        <Badge variant="secondary" className="text-[10px] bg-success/10 text-success border border-success/25">Lista</Badge>
                      ) : h.status === "vacia" ? (
                        <Badge variant="outline" className="text-[10px]">Sin datos</Badge>
                      ) : (
                        <span className="text-[11px] text-warning flex items-start gap-1"><AlertCircle size={11} className="mt-0.5 shrink-0" />{h.reason} No se importa hasta ajustarla.</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {h.status !== "vacia" && (
                        <button onClick={() => editSheetMapping(h.name)} className="text-primary hover:underline">
                          {ok ? "Ajustar columnas" : "Ajustar columnas…"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {combinado && (
          <div className="border border-border rounded-lg p-3 space-y-2 bg-muted/20">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Qué se va a importar</p>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-2 py-1 rounded-md bg-success/10 border border-success/25 text-success font-semibold">{combinado.stats.productos.toLocaleString()} productos de {usables.length} hoja{usables.length === 1 ? "" : "s"}</span>
              {combinado.stats.secciones > 0 && <span className="px-2 py-1 rounded-md bg-info/10 border border-info/25 text-info">{combinado.stats.secciones} títulos de sección → categorías</span>}
              {combinado.stats.sinPrecio > 0 && <span className="px-2 py-1 rounded-md bg-warning/10 border border-warning/25 text-warning">{combinado.stats.sinPrecio} sin precio {multiNoPrice ? "(se importan)" : "(se omiten)"}</span>}
              {combinado.stats.sinNombre > 0 && <span className="px-2 py-1 rounded-md bg-muted border border-border text-muted-foreground">{combinado.stats.sinNombre} filas sin nombre omitidas</span>}
              {combinado.stats.repetidos > 0 && <span className="px-2 py-1 rounded-md bg-muted border border-border text-muted-foreground" title="El mismo código aparece más de una vez (también entre hojas): se usa la primera">{combinado.stats.repetidos} códigos repetidos omitidos</span>}
              {monedas.length > 1 && <span className="px-2 py-1 rounded-md bg-warning/10 border border-warning/25 text-warning">Monedas distintas entre hojas: {monedas.join(", ")}</span>}
            </div>
            <label className="flex items-start gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={multiNoPrice} onChange={(e) => toggleMultiNoPrice(e.target.checked)} className="mt-0.5" />
              <span>Importar también los productos <strong>sin precio</strong> (en todas las hojas)</span>
            </label>
            <p className="text-[11px] text-muted-foreground">El nombre de la hoja queda como categoría/formato de cada producto que no traiga la suya.</p>
          </div>
        )}

        {importing && (
          <div className="space-y-1.5">
            <Progress value={progress} />
            <p className="text-xs text-center text-muted-foreground">Importando... {progress}%</p>
          </div>
        )}
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <AlertCircle size={14} className="mt-0.5 shrink-0" /><span>{error}</span>
          </div>
        )}

        <Button onClick={handleImport} className="w-full" disabled={importing || !combinado || combinado.stats.productos === 0}>
          <Upload size={15} className="mr-2" />
          Importar {combinado ? combinado.stats.productos.toLocaleString() : 0} productos de {usables.length} hoja{usables.length === 1 ? "" : "s"} como un solo catálogo
        </Button>
      </div>
    );
  }

  // ── Step: column mapping ──
  if (step === "map") {
    const missingRequired = SYSTEM_FIELDS.filter(f => f.required && (colMap[f.key] === NONE || colMap[f.key] === undefined));

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <FileText size={15} className="text-primary" />
          <span className="text-sm font-medium">{file.name}</span>
          {selectedSheet && <Badge variant="outline">Hoja: {selectedSheet}</Badge>}
          <Badge variant="secondary">{headers.length} columnas</Badge>
          {/* Selector de fila de encabezados */}
          <div className="flex items-center gap-1 ml-2 bg-muted rounded-md px-2 py-1">
            <span className="text-[10px] text-muted-foreground">Encabezados en fila:</span>
            <button onClick={() => handleHeaderRowChange(-1)} className="text-muted-foreground hover:text-foreground px-1 font-bold">−</button>
            <span className="text-xs font-mono font-semibold w-5 text-center">{headerRowIdx + 1}</span>
            <button onClick={() => handleHeaderRowChange(1)} className="text-muted-foreground hover:text-foreground px-1 font-bold">+</button>
          </div>
          {!file?.name.toLowerCase().endsWith('.pdf') && !multiEditing && (
            <button onClick={() => setStep("sheet")} className="text-xs text-muted-foreground underline ml-auto">
              Cambiar hoja
            </button>
          )}
        </div>

        {/* Preview */}
        <div className="overflow-auto max-h-64 border border-border rounded-lg">
          <table className="w-full text-xs">
            <thead>
              <tr>
                {headers.map((h, i) => (
                  <th key={i} className="border-b border-border px-2 py-1.5 bg-muted text-left font-medium whitespace-nowrap sticky top-0 z-10">
                    {h || `Col ${i + 1}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.map((row, ri) => (
                <tr key={ri} className="border-b border-border/50 last:border-0">
                  {headers.map((_, ci) => (
                    <td key={ci} className="px-2 py-1 text-muted-foreground truncate max-w-[100px]">
                      {(row[ci] || "").toString().slice(0, 30)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mapping table */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
            Mapeo de columnas — asigna cada campo del sistema a la columna del archivo
          </p>
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-muted/60 border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-muted-foreground w-1/2">Campo del sistema</th>
                  <th className="px-3 py-2 text-left font-medium text-muted-foreground w-1/2">Columna del archivo</th>
                </tr>
              </thead>
              <tbody>
                {SYSTEM_FIELDS.map((field) => {
                  const val = colMap[field.key];
                  const isAutoDetected = val !== NONE && val !== undefined;
                  return (
                    <tr key={field.key} className="border-b border-border/50 last:border-0">
                      <td className="px-3 py-2">
                        <span className="font-medium">{field.label}</span>
                        {field.required && <span className="text-destructive ml-1">*</span>}
                        {isAutoDetected && !field.required && (
                          <Badge variant="secondary" className="ml-2 text-[10px] py-0">auto</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={val === NONE || val === undefined ? NONE : val}
                          onChange={(e) => {
                            const v = e.target.value;
                            setColMap(prev => ({ ...prev, [field.key]: v === NONE ? NONE : parseInt(v) }));
                          }}
                          className={`w-full h-7 text-xs border rounded px-1.5 bg-background ${
                            field.required && (val === NONE || val === undefined)
                              ? "border-destructive"
                              : "border-input"
                          }`}
                        >
                          <option value={NONE}>— No mapear —</option>
                          {headers.map((h, i) => (
                            <option key={i} value={i}>{h || `Columna ${i + 1}`}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {missingRequired.length > 0 && (
            <p className="text-xs text-destructive mt-1.5 flex items-center gap-1">
              <AlertCircle size={11} /> Campos obligatorios sin asignar: {missingRequired.map(f => f.label).join(", ")}
            </p>
          )}
        </div>

        {/* Qué se va a importar */}
        {analysis && (
          <div className="border border-border rounded-lg p-3 space-y-3 bg-muted/20">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Qué se va a importar</p>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-2 py-1 rounded-md bg-success/10 border border-success/25 text-success font-semibold">{analysis.productos.toLocaleString()} productos</span>
              {analysis.secciones > 0 && <span className="px-2 py-1 rounded-md bg-info/10 border border-info/25 text-info" title="Filas de una sola celda: no son productos; su texto pasa a la categoría de los productos que siguen">{analysis.secciones} títulos de sección → categorías</span>}
              {analysis.sinPrecio > 0 && <span className="px-2 py-1 rounded-md bg-warning/10 border border-warning/25 text-warning">{analysis.sinPrecio} sin precio {includeNoPrice ? "(se importan)" : "(se omiten)"}</span>}
              {analysis.sinNombre > 0 && <span className="px-2 py-1 rounded-md bg-muted border border-border text-muted-foreground">{analysis.sinNombre} filas sin nombre omitidas</span>}
              {analysis.repetidos > 0 && <span className="px-2 py-1 rounded-md bg-muted border border-border text-muted-foreground" title="El mismo código aparece más de una vez: se usa la primera">{analysis.repetidos} códigos repetidos</span>}
            </div>
            <div className="grid sm:grid-cols-2 gap-3 items-start">
              <div className="space-y-1.5">
                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <input type="checkbox" checked={useSections} onChange={(e) => setUseSections(e.target.checked)} className="mt-0.5" />
                  <span>Tratar las filas de una sola celda como <strong>títulos de sección</strong> (categoría), no como productos</span>
                </label>
                {colMap.offered_cost !== NONE && colMap.offered_cost !== undefined && (
                  <label className="flex items-start gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={includeNoPrice} onChange={(e) => setIncludeNoPrice(e.target.checked)} className="mt-0.5" />
                    <span>Importar también los productos <strong>sin precio</strong></span>
                  </label>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Moneda de los precios</label>
                <select
                  value={currency}
                  onChange={(e) => { setCurrency(e.target.value); setCurrencyTouched(true); }}
                  className="w-full h-8 text-xs border border-input rounded px-1.5 bg-background"
                >
                  {[...new Set([currency, "USD", "EUR", "CUP", "MLC", "GBP", "CAD"])].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <p className="text-[10px] text-muted-foreground">
                  {detectedCurrency && !currencyTouched
                    ? `Detectada en el encabezado "${detectedCurrency.from}". Cámbiala si no es correcta.`
                    : currencyTouched ? "Elegida por ti." : "No se encontró la moneda en el archivo: se usa la del catálogo."}
                </p>
              </div>
            </div>
          </div>
        )}

        {importing && (
          <div className="space-y-1.5">
            <Progress value={progress} />
            <p className="text-xs text-center text-muted-foreground">Importando... {progress}%</p>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <AlertCircle size={14} className="mt-0.5 shrink-0" /><span>{error}</span>
          </div>
        )}

        {multiEditing ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { setMultiEditing(null); setStep("multi"); }} className="flex-1">Cancelar</Button>
            <Button onClick={saveSheetMapping} className="flex-1" disabled={missingRequired.length > 0}>
              Guardar columnas de «{multiEditing}» y volver
            </Button>
          </div>
        ) : (
          <Button
            onClick={handleImport}
            className="w-full"
            disabled={importing || missingRequired.length > 0}
          >
            <Upload size={15} className="mr-2" />
            Importar {headers.length > 0 ? `desde "${selectedSheet || file?.name}"` : "archivo"}
          </Button>
        )}
      </div>
    );
  }

  return null;
}