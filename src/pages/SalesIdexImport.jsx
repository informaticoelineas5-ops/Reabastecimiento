import React, { useState, useEffect, useMemo, useRef } from "react";
import { catVClass } from "@/utils/catVStyle";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { TrendingUp, Settings, Save, CheckCircle2, ChevronDown, X, Search, HelpCircle, BarChart2, Warehouse, Building2 } from "lucide-react";
import { FilterBar, FilterField } from "@/components/common/FilterBar";
import ExportMenu from "@/components/common/ExportMenu";
import { exportCsv, exportPdf } from "@/utils/exportTable";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { fetchSalesIndicesAlmacenStream, computeIndiceAvg, almacenesSinClave } from "@/api/salesIndicesClient";
import AlmacenSearchSelect from "@/components/common/AlmacenSearchSelect";
import SearchSelect from "@/components/common/SearchSelect";
import {
  SELECTABLE_INDICES,
  DEFAULT_SELECTED_INDICES,
  getUserPreferences,
  saveUserPreferences,
} from "@/api/userPreferencesClient";
import { fetchAlmacenes, fetchProductsForAlmacen } from "@/api/externalSupabaseClient";
import { friendlyError } from "@/utils/apiErrors";
import IndicesHelpModal from "@/components/IndicesHelpModal";
import SalesSummary from "@/components/sales/SalesSummary";
import ProductDetailSheet from "@/components/product/ProductDetailSheet";
import * as XLSX from "xlsx";

const INDEX_GROUPS = (() => {
  const groups = {};
  for (const idx of SELECTABLE_INDICES) {
    const g = idx.group ?? "Ventas";
    if (!groups[g]) groups[g] = [];
    groups[g].push(idx);
  }
  return Object.entries(groups);
})();

// ── Componentes reutilizables ────────────────────────────────────────────────

// Combobox de búsqueda mientras se escribe (igual que DirectReplenishment)
function SuministradorCombobox({ label, value, onChange, options, loading, disabled, placeholder }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return options;
    return options.filter(o => o.toLowerCase().includes(q));
  }, [options, search]);
  return (
    <div className="space-y-1.5" ref={ref}>
      {label && <p className="text-xs font-medium text-muted-foreground">{label}</p>}
      <div className="relative">
        <div className={`flex items-center h-8 border rounded-md bg-background text-xs overflow-hidden transition-colors ${open ? "border-primary ring-1 ring-ring" : "border-input"} ${disabled ? "opacity-50 pointer-events-none" : ""}`}>
          <Search size={13} className="ml-2.5 text-muted-foreground shrink-0" />
          <input
            className="flex-1 px-2 h-full outline-none bg-transparent placeholder:text-muted-foreground"
            placeholder={loading ? "Cargando..." : placeholder ?? "Buscar suministrador..."}
            value={value || search}
            onChange={e => { if (value) onChange(""); setSearch(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            disabled={loading || disabled}
          />
          {(value || search) && (
            <button onClick={() => { onChange(""); setSearch(""); }} className="px-1.5 hover:text-destructive shrink-0"><X size={11} /></button>
          )}
          <ChevronDown size={12} className={`mr-2 text-muted-foreground shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
        {open && !value && (
          <div className="absolute z-50 top-full mt-1 w-full bg-popover border border-border rounded-md shadow-lg max-h-52 overflow-y-auto">
            {loading ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">Cargando...</div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">Sin coincidencias</div>
            ) : (
              <>
                <button className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted hover:text-foreground text-muted-foreground italic border-b border-border/50"
                  onClick={() => { onChange(""); setSearch(""); setOpen(false); }}>
                  Todos los suministradores ({options.length})
                </button>
                {filtered.slice(0, 150).map(o => (
                  <button key={o} className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted hover:text-foreground"
                    onClick={() => { onChange(o); setSearch(""); setOpen(false); }}>
                    {o}
                  </button>
                ))}
                {filtered.length > 150 && (
                  <div className="px-3 py-1.5 text-[10px] text-muted-foreground border-t border-border/50">
                    Mostrando 150 de {filtered.length} — escribe más para filtrar
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {value && <Badge variant="secondary" className="text-xs">{value}</Badge>}
    </div>
  );
}



export default function SalesIndexConfig() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedAlmacenes, setSelectedAlmacenes] = useState([]);
  const [selectedSuministrador, setSelectedSuministrador] = useState(""); // single value typeahead
  const [showIndicesPanel, setShowIndicesPanel] = useState(false);
  const [selectedIndices, setSelectedIndices] = useState(DEFAULT_SELECTED_INDICES);
  const [saving, setSaving] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [prefsApplied, setPrefsApplied] = useState(false);

  const [viewMode, setViewMode] = useState("indices");
  const [previewSuministrador, setPreviewSuministrador] = useState("all"); // tabla header filter

  const [selectedIdx, setSelectedIdx] = useState(null);   // producto abierto en el panel de detalle (Índices)

  const initializedRef = useRef(false);
  const savedSnapRef = useRef(null);       // lo último guardado (para saber si hay cambios)
  const pendingRef = useRef(false);        // hay cambios sin guardar
  const [autoStatus, setAutoStatus] = useState("idle");   // idle | pending | saving | saved
  const { data: userPrefs } = useQuery({
    queryKey: ["user-preferences"],
    queryFn: getUserPreferences,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (userPrefs === undefined) return;
    if (initializedRef.current) return;
    initializedRef.current = true;
    if (userPrefs?.selected_indices?.length) setSelectedIndices(userPrefs.selected_indices);
    if (userPrefs?.almacenes?.length) setSelectedAlmacenes(userPrefs.almacenes);
    else if (userPrefs?.almacen) setSelectedAlmacenes([userPrefs.almacen]);
    // suministradores preference → load first one as single value
    if (userPrefs?.suministradores?.length) setSelectedSuministrador(userPrefs.suministradores[0]);
    else if (userPrefs?.suministrador) setSelectedSuministrador(userPrefs.suministrador);
    setPrefsApplied(true);
  }, [userPrefs]);

  const { data: almacenes = [], isLoading: loadingAlmacenes, error: errorAlmacenes, refetch: recargarAlmacenes } = useQuery({
    queryKey: ["ext-almacenes"],
    queryFn: fetchAlmacenes,
    staleTime: 10 * 60 * 1000,
    retry: 1,
    meta: { silent: true },   // el aviso se muestra en esta pantalla, junto al selector
  });

  // Productos para lookup nombre (cache compartida)
  const { data: productsMap = new Map() } = useQuery({
    queryKey: ["direct-products", selectedAlmacenes],
    queryFn: async () => {
      if (!selectedAlmacenes.length) return new Map();
      const maps = await Promise.all(selectedAlmacenes.map(a => fetchProductsForAlmacen(a)));
      const merged = new Map();
      maps.forEach(m => m.forEach((v, k) => merged.set(k, v)));
      return merged;
    },
    enabled: selectedAlmacenes.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  // idTienda → { nombre, codigo } (para tabla Índices)
  const nombreByIdTienda = useMemo(() => {
    const m = new Map();
    for (const p of productsMap.values()) {
      const id = String(p.id_online ?? "").trim();
      if (id && p.nombre) m.set(id, { nombre: p.nombre, codigo: p.codigo ?? "" });
    }
    return m;
  }, [productsMap]);

  // ── Índices de ventas ────────────────────────────────────────────────────────
  const [salesMap, setSalesMap] = useState(new Map());
  const [loadingSales, setLoadingSales] = useState(true);
  const [salesError, setSalesError] = useState("");

  const suministradoresDisponibles = useMemo(() => {
    const set = new Set();
    for (const entry of salesMap.values()) {
      if (entry.suministrador != null) set.add(String(entry.suministrador).trim());
    }
    return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [salesMap]);

  const almacenesCacheKey = useMemo(() => [...selectedAlmacenes].sort().join("|"), [selectedAlmacenes]);

  useEffect(() => { setPreviewSuministrador("all"); }, [almacenesCacheKey]);

  // Los índices solo se cargan cuando hay al menos un almacén seleccionado
  useEffect(() => {
    if (!prefsApplied) return;
    setSalesError("");
    if (!selectedAlmacenes.length) {
      setSalesMap(new Map());
      setLoadingSales(false);
      return;
    }
    const queryKey = ["sales-indices-db", almacenesCacheKey];
    const cached = queryClient.getQueryData(queryKey);
    if (cached) { setSalesMap(cached); setLoadingSales(false); return; }
    let cancelled = false;
    setLoadingSales(true);
    setSalesMap(new Map());
    fetchSalesIndicesAlmacenStream(selectedAlmacenes, (partial) => { if (!cancelled) setSalesMap(partial); })
      .then((fullMap) => {
        if (!cancelled) { setLoadingSales(false); queryClient.setQueryData(queryKey, fullMap); }
      })
      .catch((err) => {
        if (!cancelled) { setLoadingSales(false); setSalesError(err.message); }
      });
    return () => { cancelled = true; };
  }, [almacenesCacheKey, prefsApplied]);

  const sinClave = useMemo(() => almacenesSinClave(selectedAlmacenes), [selectedAlmacenes]);
  const sinAlmacen = selectedAlmacenes.length === 0;

  const [idxPage, setIdxPage] = useState(0);
  const [search, setSearch] = useState("");

  const allSortedRows = useMemo(() => {
    const rows = [];
    if (!selectedAlmacenes.length) return rows;
    for (const [id, entry] of salesMap.entries()) {
      // Filtro por suministrador del panel config (single value)
      if (selectedSuministrador && String(entry.suministrador ?? "").trim() !== selectedSuministrador) continue;
      // Filtro por suministrador del dropdown de la tabla
      if (previewSuministrador !== "all" && String(entry.suministrador ?? "").trim() !== previewSuministrador) continue;
      const indiceAvg = computeIndiceAvg(entry, selectedIndices);
      const prod = nombreByIdTienda.get(String(id).trim());
      rows.push({ id_tienda: id, ...entry, indiceAvg, nombre: prod?.nombre ?? "", codigo: prod?.codigo ?? "" });
    }
    rows.sort((a, b) => {
      if (a.indiceAvg == null && b.indiceAvg == null) return 0;
      if (a.indiceAvg == null) return 1;
      if (b.indiceAvg == null) return -1;
      return b.indiceAvg - a.indiceAvg;
    });
    return rows;
  }, [salesMap, selectedAlmacenes, selectedIndices, selectedSuministrador, previewSuministrador, nombreByIdTienda]);

  const tableRows = useMemo(() => allSortedRows.slice(0, 200), [allSortedRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tableRows;
    return tableRows.filter(row =>
      String(row.id_tienda).includes(q) ||
      (row.nombre || "").toLowerCase().includes(q) ||
      (row.codigo || "").toLowerCase().includes(q) ||
      (row.suministrador || "").toLowerCase().includes(q)
    );
  }, [tableRows, search]);

  useEffect(() => { setIdxPage(0); }, [salesMap, search, selectedSuministrador]);

  const IDX_PAGE_SIZE = 100;
  const idxTotalPages = Math.ceil(filteredRows.length / IDX_PAGE_SIZE);
  const idxPageRows = filteredRows.slice(idxPage * IDX_PAGE_SIZE, (idxPage + 1) * IDX_PAGE_SIZE);
  const totalProducts = allSortedRows.length;

  const handleToggleIndex = (key) =>
    setSelectedIndices(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);

  const handleSave = async (silent = false) => {
    setSaving(true);
    setAutoStatus("saving");
    try {
      await saveUserPreferences({
        almacenes: selectedAlmacenes,
        suministradores: selectedSuministrador ? [selectedSuministrador] : [],
        suministrador: selectedSuministrador || null,
        selected_indices: selectedIndices,
      });
      savedSnapRef.current = snapshotNow;
      pendingRef.current = false;
      queryClient.invalidateQueries({ queryKey: ["user-preferences"] });
      setAutoStatus("saved");
      if (silent !== true) toast({ title: "Configuración guardada", duration: 3000 });
    } catch (err) {
      setAutoStatus("error");
      toast({ title: "Error al guardar", description: err?.message, variant: "destructive", duration: 4000 });
    } finally {
      setSaving(false);
    }
  };

  // Guardado automático: cualquier cambio de almacenes, suministrador o índices se guarda solo (con una pausa de ~1,2 s).
  // Si el usuario sale de la página con cambios pendientes, se guardan al salir. Ya no hace falta pulsar «Guardar».
  const snapshotNow = JSON.stringify({ a: [...selectedAlmacenes].sort(), s: selectedSuministrador || "", i: [...selectedIndices].sort() });
  const saveRef = useRef(null);
  saveRef.current = handleSave;
  useEffect(() => {
    if (!prefsApplied) return;
    if (savedSnapRef.current === null) { savedSnapRef.current = snapshotNow; return; }   // primera lectura: lo que ya estaba guardado
    if (snapshotNow === savedSnapRef.current) { pendingRef.current = false; return; }
    pendingRef.current = true;
    setAutoStatus("pending");
    const t = setTimeout(() => { saveRef.current?.(true); }, 1200);
    return () => clearTimeout(t);
  }, [snapshotNow, prefsApplied]);
  useEffect(() => () => { if (pendingRef.current) saveRef.current?.(true); }, []);

  // Exportar Índices
  const handleExportIndices = () => {
    const data = filteredRows.map(row => {
      const base = { "ID Tienda": row.id_tienda, "Código": row.codigo, "Nombre": row.nombre, "Suministrador": row.suministrador ?? "", "Cat.V": row.categoriaVentas ?? "", "I.AVG": row.indiceAvg != null ? parseFloat(row.indiceAvg.toFixed(4)) : "" };
      for (const { key, short } of SELECTABLE_INDICES) {
        base[short] = row[key] != null ? parseFloat(Number(row[key]).toFixed(4)) : "";
      }
      return base;
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Índices");
    XLSX.writeFile(wb, `indices_ventas_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  // CSV/PDF: las mismas filas que se ven (con búsqueda y filtro aplicados); el PDF solo lleva los índices marcados para que quepa
  const specExport = (soloMarcados) => ({
    title: "Índices de ventas", filename: "indices_ventas",
    columns: [
      { header: "ID Tienda", value: r => r.id_tienda },
      { header: "Código", value: r => r.codigo ?? "" },
      { header: "Nombre", value: r => r.nombre ?? "" },
      { header: "Suministrador", value: r => r.suministrador ?? "" },
      { header: "Cat.V", value: r => r.categoriaVentas ?? "" },
      { header: "I.AVG", value: r => (r.indiceAvg != null ? Number(r.indiceAvg.toFixed(4)) : "") },
      ...SELECTABLE_INDICES.filter(i => !soloMarcados || selectedIndices.includes(i.key))
        .map(({ key, short }) => ({ header: short, value: r => (r[key] != null ? Number(Number(r[key]).toFixed(4)) : "") })),
    ],
    rows: filteredRows,
  });

  // Producto del panel de detalle: la fila de índices + los datos del catálogo (precio, fotos, almacén…)
  const selectedIdxProduct = useMemo(() => {
    if (!selectedIdx) return null;
    let prod = null;
    for (const p of productsMap.values()) { if (String(p.id_online ?? "").trim() === String(selectedIdx.id_tienda).trim()) { prod = p; break; } }
    return { ...(prod ?? {}), id_online: selectedIdx.id_tienda, codigo: selectedIdx.codigo || prod?.codigo, nombre: selectedIdx.nombre || prod?.nombre, suministrador: selectedIdx.suministrador ?? prod?.suministrador, indices: selectedIdx };
  }, [selectedIdx, productsMap]);



  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1400px] 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
            <Settings size={18} className="text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <TrendingUp size={18} className="text-primary" />
              Configuración de Índices de Ventas
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Personaliza almacenes, suministrador e índices visibles en el Catálogo.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs flex items-center gap-1.5">
            {sinAlmacen
              ? "Selecciona un almacén"
              : loadingSales
                ? <><div className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-current border-t-transparent" />Cargando índices...</>
                : `${totalProducts.toLocaleString()} productos en índices`}
          </Badge>
          {autoStatus === "error" ? (
            <Button size="sm" variant="outline" onClick={() => handleSave()} disabled={saving} className="gap-1.5 border-destructive/50 text-destructive">
              <Save size={14} /> No se guardó · Reintentar
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs rounded-md border px-2.5 h-8 border-success/40 text-success bg-success/5" title="Los cambios de almacenes e índices se guardan solos">
              <CheckCircle2 size={14} /> Cambios guardados
            </span>
          )}
        </div>
      </div>

      {errorAlmacenes && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive flex flex-wrap items-center gap-3">
          <span className="flex-1 min-w-[260px]"><strong>No se pudieron cargar los almacenes.</strong> {friendlyError(errorAlmacenes, "cargar los almacenes")} <span className="block text-[11px] opacity-80 font-mono break-all mt-1">{String(errorAlmacenes.message ?? errorAlmacenes)}</span></span>
          <Button size="sm" variant="outline" onClick={() => recargarAlmacenes()}>Reintentar</Button>
        </div>
      )}

      {/* Configuración: una franja con iconos */}
      <FilterBar>
        <FilterField icon={Warehouse} label="Almacenes que gestionas (aparecen en el Catálogo y el Ranking de Ventas)">
          <div className="w-[330px]">
            <AlmacenSearchSelect
              options={almacenes}
              value={selectedAlmacenes}
              onChange={setSelectedAlmacenes}
              loading={loadingAlmacenes}
              placeholder="Almacenes: nombre o código (593, 1053…)"
              size="sm"
            />
          </div>
        </FilterField>

        <FilterField icon={Building2} label="Suministrador (opcional)">
          <div className="w-[240px]">
            <SuministradorCombobox
              value={selectedSuministrador}
              onChange={setSelectedSuministrador}
              options={suministradoresDisponibles}
              loading={loadingSales && selectedAlmacenes.length > 0}
              disabled={selectedAlmacenes.length === 0}
              placeholder={selectedAlmacenes.length === 0 ? "Selecciona almacenes primero" : "Todos los suministradores"}
            />
          </div>
        </FilterField>

        <button
          type="button"
          onClick={() => setShowIndicesPanel(o => !o)}
          title="Índices que se muestran en el Catálogo y con los que se calcula el I.AVG"
          className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-xs font-medium transition-all duration-200 ${showIndicesPanel ? "bg-primary/10 border-primary/40 text-primary" : "bg-background border-input hover:border-primary/40 hover:bg-primary/5"}`}
        >
          <TrendingUp size={13} /> Índices visibles
          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{selectedIndices.length} / {SELECTABLE_INDICES.length}</Badge>
          <ChevronDown size={12} className={`transition-transform ${showIndicesPanel ? "rotate-180" : ""}`} />
        </button>

        <span className="h-8 inline-flex items-center text-[11px] text-muted-foreground">
          {selectedAlmacenes.length === 0 ? "" : loadingSales ? "Cargando suministradores…" : `${suministradoresDisponibles.length} suministradores`}
        </span>
      </FilterBar>

      {sinClave.length > 0 && (
        <p className="text-[11px] text-warning -mt-2">
          No se pudo identificar el código de: {sinClave.join(", ")}. Sus índices no se cargan.
        </p>
      )}

      {showIndicesPanel && (
        <div className="bg-card border border-border rounded-xl p-4 animate-in fade-in-0 slide-in-from-top-1 duration-200">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Índices visibles en Catálogo</h2>
            <Button variant="outline" size="sm" onClick={() => setShowHelp(true)} className="h-6 px-2 text-[11px] gap-1">
              <HelpCircle size={11} />Ver guía
            </Button>
          </div>
          <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {INDEX_GROUPS.map(([groupName, indices]) => (
              <div key={groupName}>
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 pb-1 border-b border-border/40">{groupName}</p>
                <div className="grid grid-cols-1 gap-1.5">
                  {indices.map(({ key, label, short }) => (
                    <div key={key} className="flex items-center gap-2">
                      <Checkbox id={`idx-${key}`} checked={selectedIndices.includes(key)} onCheckedChange={() => handleToggleIndex(key)} />
                      <Label htmlFor={`idx-${key}`} className="text-xs cursor-pointer leading-tight" title={label}>
                        <span className="font-mono text-primary mr-1">{short}</span>
                        <span className="text-muted-foreground">{label}</span>
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Leyenda */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 items-center text-xs bg-muted/30 rounded-lg px-3 py-2.5 border border-border/50">
        <span className="font-semibold text-muted-foreground uppercase tracking-wide text-[10px] shrink-0">Índices:</span>
        {[
          { short: "P.más0", cls: "text-primary", desc: "Ventas/día en días con movimiento (índice principal)" },
          { short: "P.½máx", cls: "text-muted-foreground", desc: "Ventas/día en días de alta venta" },
          { short: "P.1m", cls: "text-muted-foreground", desc: "Ventas/día últimos 30 días" },
          { short: "I.AVG", cls: "text-success", desc: "= promedio de índices seleccionados · base para calcular cuánto pedir" },
        ].map(({ short, cls, desc }) => (
          <span key={short} className="flex items-center gap-1.5 shrink-0">
            <code className={`font-bold font-mono text-[11px] ${cls}`}>{short}</code>
            <span className="text-muted-foreground text-[11px]">{desc}</span>
          </span>
        ))}
        <Button variant="ghost" size="sm" onClick={() => setShowHelp(true)} className="ml-auto h-6 px-2 text-[11px] shrink-0">Ver guía completa →</Button>
      </div>

      {/* Tabla de vista previa + tabs */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex flex-col gap-2">
          {/* Tabs + controles superiores */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold">
                {sinAlmacen
                  ? "Vista previa"
                  : loadingSales
                    ? <span className="flex items-center gap-1.5"><div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" />Vista previa — Cargando...</span>
                    : `Vista previa — Top ${tableRows.length}`}
              </h2>
              <div className="flex rounded-md border border-border overflow-hidden text-[11px]">
                <button className={`px-2.5 py-1 font-medium transition-colors ${viewMode === "indices" ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  onClick={() => setViewMode("indices")}>Índices</button>
                <button className={`px-2.5 py-1 font-medium transition-colors flex items-center gap-1 ${viewMode === "ventas-directas" ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  onClick={() => setViewMode("ventas-directas")}>
                  <BarChart2 size={11} />Resumen de ventas
                </button>
              </div>
            </div>
            {viewMode === "indices" && (
              <div className="flex items-center gap-2">
                {allSortedRows.length > 200 && <span className="text-xs text-muted-foreground">Mostrando 200 de {allSortedRows.length.toLocaleString()}</span>}
                {idxTotalPages > 1 && (
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={idxPage === 0} onClick={() => setIdxPage(p => p - 1)}>← Ant.</Button>
                    <span className="text-xs text-muted-foreground px-1">{idxPage + 1}/{idxTotalPages}</span>
                    <Button variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={idxPage >= idxTotalPages - 1} onClick={() => setIdxPage(p => p + 1)}>Sig. →</Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Filtro de la tabla (solo Índices) */}
          {viewMode === "indices" && suministradoresDisponibles.length > 0 && !selectedSuministrador && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2">
              <span className="text-xs text-muted-foreground shrink-0">Ver solo:</span>
              <SearchSelect
                value={previewSuministrador}
                onChange={v => { setPreviewSuministrador(v); setIdxPage(0); }}
                options={suministradoresDisponibles}
                allValue="all" allLabel="Todos los suministradores"
                placeholder="Todos" size="xs" className="w-[220px]"
              />
            </div>
          )}

          {/* Buscador a la izquierda · Exportar a la derecha (misma estructura que Catálogo, Ranking y Alertas) */}
          {viewMode === "indices" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-80 max-w-full">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por ID Tienda, nombre, código o suministrador..." className="h-9 pl-8 text-xs" />
              </div>
              <div className="ml-auto flex items-center gap-2">
                <ExportMenu disabled={filteredRows.length === 0} onExcel={handleExportIndices} onCsv={() => exportCsv(specExport(false))} onPdf={() => exportPdf(specExport(true))} />
              </div>
            </div>
          )}

        </div>

        {/* ── Tab Índices ────────────────────────────────────────────────────── */}
        {viewMode === "indices" && (
          <>
            <div className="overflow-auto max-h-[560px]">
              <table className="w-full text-xs">
                <thead className="sticky top-0 z-20">
                  <tr className="bg-muted border-b border-border">
                    <th className="px-3 py-2 text-left font-medium sticky left-0 bg-muted z-30 whitespace-nowrap">ID Tienda</th>
                    <th className="px-3 py-2 text-left font-medium bg-muted min-w-[160px]">Nombre</th>
                    <th className="px-3 py-2 text-left font-medium bg-muted whitespace-nowrap">Suministrador</th>
                    <th className="px-3 py-2 text-center font-medium bg-muted">Cat.V</th>
                    <th className="px-3 py-2 text-right font-medium bg-muted">I.AVG</th>
                    {SELECTABLE_INDICES.map(({ key, short, label }) => (
                      <th key={key} className={`px-3 py-2 text-right font-medium whitespace-nowrap transition-opacity ${selectedIndices.includes(key) ? "opacity-100" : "opacity-30"}`} title={label}>
                        {short}{selectedIndices.includes(key) && <span className="ml-0.5 text-success">✓</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {idxPageRows.map(row => (
                    <tr key={row.id_tienda} onClick={() => setSelectedIdx(row)} title="Clic para ver las ventas del producto" className="border-b border-border/50 last:border-0 hover:bg-muted/20 transition-colors cursor-pointer">
                      <td className="px-3 py-1.5 font-mono text-primary sticky left-0 bg-card z-10 whitespace-nowrap">{row.id_tienda}</td>
                      <td className="px-3 py-1.5 max-w-[200px] truncate text-foreground" title={row.nombre}>{row.nombre || <span className="text-muted-foreground/40">—</span>}</td>
                      <td className="px-3 py-1.5 text-muted-foreground whitespace-nowrap max-w-[130px] truncate" title={row.suministrador}>{row.suministrador || <span className="opacity-40">—</span>}</td>
                      <td className="px-3 py-1.5 text-center">
                        {row.categoriaVentas != null ? (
                          <Badge className={`text-[10px] ${catVClass(row.categoriaVentas)}`}>{row.categoriaVentas}</Badge>
                        ) : "—"}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono">{row.indiceAvg != null ? row.indiceAvg.toFixed(3) : "—"}</td>
                      {SELECTABLE_INDICES.map(({ key }) => (
                        <td key={key} className={`px-3 py-1.5 text-right font-mono transition-opacity ${selectedIndices.includes(key) ? "opacity-100" : "opacity-30"}`}>
                          {row[key] != null ? Number(row[key]).toFixed(3) : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {tableRows.length === 0 && (
                    <tr>
                      <td colSpan={5 + SELECTABLE_INDICES.length} className="text-center text-muted-foreground py-12">
                        {sinAlmacen
                          ? "Selecciona al menos un almacén para ver sus índices de ventas."
                          : loadingSales
                            ? <div className="flex items-center justify-center gap-2"><div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" /><span>Cargando índices de ventas...</span></div>
                            : salesError
                              ? <span className="text-destructive">No se pudieron cargar los índices: {salesError}</span>
                              : "No hay datos de índices para los almacenes seleccionados."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 border-t border-border bg-muted/30 text-xs text-muted-foreground flex items-center justify-between flex-wrap gap-2">
              <span>
                {search.trim()
                  ? `${filteredRows.length} resultado(s) para "${search.trim()}"`
                  : selectedSuministrador
                    ? `Suministrador: ${selectedSuministrador} · ${filteredRows.length} producto(s)`
                    : `Top 200 por I.AVG${allSortedRows.length > 200 ? ` · Total: ${allSortedRows.length.toLocaleString()} productos` : ""}`}
              </span>
              {idxTotalPages > 1 && (
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={idxPage === 0} onClick={() => setIdxPage(p => p - 1)}>← Ant.</Button>
                  <span className="text-xs px-1">Pág. {idxPage + 1} / {idxTotalPages}</span>
                  <Button variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={idxPage >= idxTotalPages - 1} onClick={() => setIdxPage(p => p + 1)}>Sig. →</Button>
                </div>
              )}
            </div>
          </>
        )}

        {viewMode === "ventas-directas" && (
          <div className="p-4">
            <SalesSummary productsMap={productsMap} selectedAlmacenes={selectedAlmacenes} />
          </div>
        )}
      </div>

      <IndicesHelpModal open={showHelp} onClose={() => setShowHelp(false)} />
      <ProductDetailSheet variant="ventas" product={selectedIdxProduct} onClose={() => setSelectedIdx(null)} />
    </div>
  );
}
