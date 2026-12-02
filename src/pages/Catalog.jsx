import ProductDetailSheet from "@/components/product/ProductDetailSheet";
import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import MultiFilterPopover from "@/components/common/MultiFilterPopover";

import { Package, Loader2, Warehouse, Building2, FolderTree, BarChart3 } from "lucide-react";
import ViewToolbar from "@/components/common/ViewToolbar";
import ExportMenu from "@/components/common/ExportMenu";
import { FilterSearch } from "@/components/common/FilterBar";
import { exportCsv, exportXlsx, exportPdf } from "@/utils/exportTable";
import CatalogFilters from "../components/catalog/CatalogFilter";
import CatalogTable from "../components/catalog/CatalogTable";
import { fetchIndgRowsForAlmacenes, rowsToProducts } from "@/api/indgApSubClient";
import { computeIndiceAvg, calcCategoria, extractAlmacenKey } from "@/api/salesIndicesClient";
import { getUserPreferences, DEFAULT_SELECTED_INDICES, SELECTABLE_INDICES } from "@/api/userPreferencesClient";

const PAGE_SIZE = 50;

// Normaliza un producto externo al formato que espera CatalogTable
function normalizeProduct(p, selectedKeys = []) {
  const indices = p.indices ?? null;
  const indiceAvg = computeIndiceAvg(indices, selectedKeys);
  return {
    ...p,
    offer_external_id: p.id_online,
    existencia_fisica:  p.cantidad     ?? 0,
    stock_reserva:      p.reserved_qty ?? 0,
    stock_tienda:       0,
    fotos: Array.isArray(p.fotos) ? p.fotos.map(f => f.foto).filter(Boolean) : [],
    indices,
    indiceAvg,
    categoriaVentas: calcCategoria(indiceAvg),
    estadoAnuncio: p.estadoAnuncio ?? null,
  };
}

import { diasSinVender, esEsporadico } from "@/utils/ventasMes";

const SIN_VALOR = "(sin dato)";
const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const comparar = (a, b) => {
  if (a == null && b == null) return 0;
  if (a == null) return 1;      // los vacíos siempre al final
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
};
const opciones = (productos, getter) => {
  const m = new Map();
  for (const p of productos) { const v = getter(p) || SIN_VALOR; m.set(v, (m.get(v) ?? 0) + 1); }
  return [...m.entries()].sort((x, y) => (x[0] === SIN_VALOR) - (y[0] === SIN_VALOR) || collator.compare(x[0], y[0])).map(([value, count]) => ({ value, label: value, count }));
};

export default function Catalog() {
  const [filtroAlmacenes, setFiltroAlmacenes] = useState([]);
  const [filtroSuministradores, setFiltroSuministradores] = useState([]);
  const [filtroCategorias, setFiltroCategorias] = useState([]);
  const [filtroCatV, setFiltroCatV] = useState([]);
  const [filters, setFilters] = useState({
    search: "", estado_anuncio: "all", stock_status: "all", ultima_venta: "all", esporadica: false,
  });
  const [sortField, setSortField] = useState("nombre");
  const [sortDir,   setSortDir]   = useState("asc");
  const [page, setPage]           = useState(0);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [toolbarEl, setToolbarEl] = useState(null);   // hueco de la fila de herramientas (junto a Exportar) donde se pinta el selector de columnas

  // Preferencias del usuario vía React Query (se invalida desde SalesIndexConfig al guardar)
  const { data: userPrefs } = useQuery({
    queryKey:  ["user-preferences"],
    queryFn:   getUserPreferences,
    staleTime: 5 * 60 * 1000,
  });

  // Índices seleccionados: siempre reflejan las prefs guardadas
  const selectedIndices = userPrefs?.selected_indices?.length
    ? userPrefs.selected_indices
    : DEFAULT_SELECTED_INDICES;

  // Derive configured almacenes and suministradores from user prefs
  const configuredAlmacenes = userPrefs?.almacenes?.length
    ? userPrefs.almacenes
    : (userPrefs?.almacen ? [userPrefs.almacen] : []);

  const configuredSuministradores = userPrefs?.suministradores ?? [];

  // Todas las filas de los almacenes configurados, UNA sola descarga. Todo lo demás (almacén, suministrador, categoría,
  // búsqueda, orden) se aplica aquí en el navegador. La descarga se guarda por almacén: si el usuario quita uno de sus
  // almacenes, el resto sale de la caché y no se vuelve a pedir nada al servidor.
  const keysConfig = [...new Set(configuredAlmacenes.map(extractAlmacenKey).filter(Boolean))].sort().join(",");
  const { data: rowsByKey, isLoading, isFetching, error: loadError } = useQuery({
    queryKey:  ["ext-catalog-rows", keysConfig],
    queryFn:   () => fetchIndgRowsForAlmacenes(configuredAlmacenes),
    enabled:   configuredAlmacenes.length > 0,
    staleTime: 10 * 60 * 1000,
    placeholderData: (prev) => prev,
  });

  // Productos de los almacenes configurados (normalizados), con el filtro de suministradores de las preferencias
  const productosConfig = useMemo(() => {
    if (!rowsByKey) return [];
    const supSet = configuredSuministradores.length ? new Set(configuredSuministradores) : null;
    const keys = new Set(configuredAlmacenes.map(extractAlmacenKey).filter(Boolean));
    const rows = [];
    for (const [k, r] of rowsByKey) if (keys.has(k)) rows.push(...r);
    return rowsToProducts(rows)
      .filter(p => !supSet || supSet.has(p.suministrador))
      .map(p => normalizeProduct(p, selectedIndices));
  }, [rowsByKey, keysConfig, JSON.stringify(configuredSuministradores), JSON.stringify(selectedIndices)]);

  // Almacén elegido en el filtro (por clave); vacío = todos los configurados
  const keysFiltroAlmacen = useMemo(
    () => new Set(filtroAlmacenes.map(extractAlmacenKey).filter(Boolean)),
    [filtroAlmacenes]
  );
  const porAlmacen = useMemo(
    () => keysFiltroAlmacen.size ? productosConfig.filter(p => keysFiltroAlmacen.has(String(p.almacenKey))) : productosConfig,
    [productosConfig, keysFiltroAlmacen]
  );

  // Listas de los filtros (con la cantidad de productos de cada valor)
  const opcionesAlmacen = useMemo(() => {
    const cnt = new Map();
    productosConfig.forEach(p => cnt.set(String(p.almacenKey), (cnt.get(String(p.almacenKey)) ?? 0) + 1));
    return configuredAlmacenes.map(a => ({ value: a, label: a, count: cnt.get(extractAlmacenKey(a)) ?? 0 }));
  }, [productosConfig, configuredAlmacenes]);
  const opcionesSuministrador = useMemo(() => opciones(porAlmacen, p => p.suministrador), [porAlmacen]);
  const opcionesCategoria     = useMemo(() => opciones(porAlmacen, p => p.categoria_online), [porAlmacen]);
  const opcionesCatV          = useMemo(() => opciones(porAlmacen, p => p.categoriaVentas), [porAlmacen]);
  const availableEstados = useMemo(
    () => [...new Set(porAlmacen.map(p => p.estadoAnuncio).filter(Boolean))].sort(),
    [porAlmacen]
  );

  // Todos los filtros y el orden, en el navegador
  const filteredOffers = useMemo(() => {
    const txt = filters.search?.trim().toLowerCase();
    const sup = new Set(filtroSuministradores), cat = new Set(filtroCategorias), cv = new Set(filtroCatV);
    const out = porAlmacen.filter(p => {
      if (txt && !(
        String(p.nombre ?? "").toLowerCase().includes(txt) || String(p.codigo ?? "").toLowerCase().includes(txt) ||
        String(p.marca ?? "").toLowerCase().includes(txt) || String(p.id_online ?? "").toLowerCase().includes(txt)
      )) return false;
      if (sup.size && !sup.has(p.suministrador || SIN_VALOR)) return false;
      if (cat.size && !cat.has(p.categoria_online || SIN_VALOR)) return false;
      if (cv.size && !cv.has(p.categoriaVentas || SIN_VALOR)) return false;
      if (filters.ultima_venta && filters.ultima_venta !== "all") {
        const d = diasSinVender(p.indices?.vm);
        if (filters.ultima_venta === "none") { if (d != null) return false; }
        else if (d != null && d < Number(filters.ultima_venta)) return false;   // sin fecha de venta cuenta como «sin ventas»
      }
      if (filters.esporadica && !esEsporadico(p.indices?.vm)) return false;
      if (filters.estado_anuncio !== "all" && p.estadoAnuncio !== filters.estado_anuncio) return false;
      if (filters.stock_status === "in_stock"    && (p.cantidad ?? 0) <= 0) return false;
      if (filters.stock_status === "no_stock"    && (p.cantidad ?? 0) >  0) return false;
      if (filters.stock_status === "reserva_only" && ((p.reserved_qty ?? 0) <= 0 || (p.cantidad ?? 0) > 0)) return false;
      return true;
    });
    const dir = sortDir === "desc" ? -1 : 1;
    return out.sort((x, y) => dir * comparar(x[sortField], y[sortField]));
  }, [porAlmacen, filters, filtroSuministradores, filtroCategorias, filtroCatV, sortField, sortDir]);

  const total = filteredOffers.length;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const offers = useMemo(() => filteredOffers.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), [filteredOffers, page]);

  const handleFiltersChange = (f) => { setFilters(f); setPage(0); };
  const handleSort = (field, dir) => { setSortField(field); setSortDir(dir); setPage(0); };
  const cambiar = (setter) => (v) => { setter(v); setPage(0); };

  // Effective almacen label for export filename
  const exportAlmacenLabel = filtroAlmacenes.length === 1
    ? filtroAlmacenes[0]
    : configuredAlmacenes.length === 1
      ? configuredAlmacenes[0]
      : `${filtroAlmacenes.length || configuredAlmacenes.length}_almacenes`;

  // Exportación: lo que se ve (todas las filas ya filtradas y ordenadas, no solo la página)
  const etiquetaIndice = (k) => SELECTABLE_INDICES.find(i => i.key === k)?.short ?? k;
  const specExport = () => ({
    title: "Catálogo",
    filename: `catalogo_${(exportAlmacenLabel || "").replace(/[^a-z0-9]/gi, "_")}`,
    rows: filteredOffers,
    columns: [
      { header: "Código", value: o => o.codigo },
      { header: "Nombre", value: o => o.nombre },
      { header: "Marca", value: o => o.marca },
      { header: "Suministrador", value: o => o.suministrador },
      { header: "Almacén", value: o => o.almacenSel ?? o.proveedor },
      { header: "Categoría", value: o => o.categoria_online },
      { header: "ID Tienda", value: o => o.offer_external_id },
      { header: "Precio", value: o => o.precio },
      { header: "Existencia", value: o => o.existencia_fisica },
      { header: "Reserva", value: o => o.stock_reserva },
      { header: "Estado anuncio", value: o => o.estadoAnuncio },
      { header: "I.AVG", value: o => (o.indiceAvg != null ? Number(o.indiceAvg.toFixed(3)) : "") },
      { header: "Cat. ventas", value: o => o.categoriaVentas },
      ...selectedIndices.map(k => ({ header: etiquetaIndice(k), value: o => (o.indices?.[k] != null ? Number(Number(o.indices[k]).toFixed(3)) : "") })),
    ],
  });

  // Show CTA if no almacenes configured yet
  if (userPrefs !== undefined && configuredAlmacenes.length === 0) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-[60vh] space-y-4 text-center">
        <Warehouse size={48} className="text-muted-foreground opacity-30" />
        <h2 className="text-lg font-semibold">No tienes almacenes configurados</h2>
        <p className="text-sm text-muted-foreground max-w-sm">
          Configura tus almacenes en Índices de Ventas para poder ver el catálogo.
        </p>
        <Link to="/SalesIndexImport">
          <Button size="sm">Ir a Índices de Ventas</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1400px] 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
            <Package size={18} className="text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Catálogo</h1>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              {isFetching && <Loader2 size={10} className="animate-spin" />}
              {configuredAlmacenes.length > 0
                ? `${total.toLocaleString()} productos`
                : "Configura tus almacenes"}
            </p>
          </div>
        </div>
      </div>

      {configuredAlmacenes.length > 0 ? (
        <>
          {/* Filtros (solo selectores) · debajo: buscador a la izquierda, Exportar y Columnas a la derecha */}
          <ViewToolbar
            filters={
              <CatalogFilters
                filters={filters}
                onFiltersChange={handleFiltersChange}
                availableEstados={availableEstados}
                leading={
                  <>
                    <MultiFilterPopover label="Almacén" icon={Warehouse} options={opcionesAlmacen}
                      value={filtroAlmacenes} onChange={cambiar(setFiltroAlmacenes)} placeholder="Buscar almacén…" width={260} />
                    <MultiFilterPopover label="Suministrador" icon={Building2} options={opcionesSuministrador}
                      value={filtroSuministradores} onChange={cambiar(setFiltroSuministradores)} placeholder="Buscar suministrador…" />
                    <MultiFilterPopover label="Categoría" icon={FolderTree} options={opcionesCategoria}
                      value={filtroCategorias} onChange={cambiar(setFiltroCategorias)} placeholder="Buscar categoría…" />
                    <MultiFilterPopover label="Categoría de ventas" icon={BarChart3} options={opcionesCatV}
                      value={filtroCatV} onChange={cambiar(setFiltroCatV)} placeholder="A, B, C…" />
                  </>
                }
                extraActive={!!(filtroAlmacenes.length || filtroSuministradores.length || filtroCategorias.length || filtroCatV.length)}
                onClearExtra={() => { setFiltroAlmacenes([]); setFiltroSuministradores([]); setFiltroCategorias([]); setFiltroCatV([]); }}
              />
            }
            search={<FilterSearch className="w-full" value={filters.search || ""} onChange={(v) => handleFiltersChange({ ...filters, search: v })} placeholder="Buscar por código, nombre o marca…" />}
            actions={
              <>
                <ExportMenu
                  disabled={!filteredOffers.length}
                  onCsv={() => exportCsv(specExport())}
                  onExcel={() => exportXlsx(specExport())}
                  onPdf={() => exportPdf(specExport())}
                />
                <div ref={setToolbarEl} className="flex items-center" />
              </>
            }
          />

          {loadError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              No se pudo cargar el catálogo: {loadError.message}
            </div>
          )}

          {/* Tabla */}
          {isLoading && !offers.length ? (
            <Skeleton className="h-[400px] w-full" />
          ) : (
            <CatalogTable
              offers={offers}
              sortField={sortField}
              sortDir={sortDir}
              onSort={handleSort}
              onSelectProduct={setSelectedProduct}
              toolbarEl={toolbarEl}
            />
          )}

          {/* Paginación */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Mostrando {(page * PAGE_SIZE + 1).toLocaleString()}–{Math.min((page + 1) * PAGE_SIZE, total).toLocaleString()} de {total.toLocaleString()}
              </p>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline" size="sm"
                  disabled={page === 0 || isFetching}
                  onClick={() => setPage(p => p - 1)}
                >
                  Anterior
                </Button>
                <Badge variant="secondary" className="px-3 py-1">
                  {page + 1} / {totalPages}
                </Badge>
                <Button
                  variant="outline" size="sm"
                  disabled={page >= totalPages - 1 || isFetching}
                  onClick={() => setPage(p => p + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-20 text-muted-foreground">
          <Warehouse size={40} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">Configura tus almacenes en Índices de Ventas para ver el catálogo</p>
        </div>
      )}

      {/* Detalle del producto (panel derecho, igual en todas las vistas) */}
      <ProductDetailSheet product={selectedProduct} onClose={() => setSelectedProduct(null)} />
    </div>
  );
}
