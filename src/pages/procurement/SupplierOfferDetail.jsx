import React, { useState, useMemo } from "react";
import { useParams, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Upload, Package, Link2, ShoppingCart, CheckCircle2, AlertCircle, Search, Loader2, History, Sparkles, X, Ban, RotateCcw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { format, differenceInCalendarDays, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import OfferImporter from "@/components/procurement/OfferImporter";
import ProductMatcher from "@/components/procurement/ProductMatcher";
import ProposalTable from "@/components/procurement/ProposalTable";
import ManualItemsForm from "@/components/procurement/ManualItemsForm";
import CatalogInfoDialog from "@/components/procurement/CatalogInfoDialog";
import { Button } from "@/components/ui/button";
import PriceHistoryModal from "@/components/procurement/PriceHistoryModal";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { getUserPreferences } from "@/api/userPreferencesClient";
import { fetchProductsByIdOnlines } from "@/api/externalSupabaseClient";
import { setCatalogItemDiscontinued } from "@/api/supplierCatalogClient";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";

const STATUS_OPTS = ["draft","imported","partially_matched","fully_matched","ordered","expired","archived"];
const STATUS_LABELS = { draft:"Borrador", imported:"Importado", partially_matched:"Asoc. parcial", fully_matched:"Asociado completo", ordered:"Con pedido", expired:"Vencido", archived:"Archivado" };

// Detalle de un CATÁLOGO del proveedor (lista de precios). En la API sigue siendo `SupplierOffer` (/supplier-offers).
// Vigencia del catálogo para el chip de la cabecera: sin fecha / vencido / vence pronto (≤ 7 días) / vigente
function vigencia(validUntil) {
  if (!validUntil) return { txt: "Precios sin fecha de vencimiento", cls: "text-muted-foreground border-border" };
  const d = differenceInCalendarDays(parseISO(String(validUntil).slice(0, 10)), new Date());
  if (d < 0) return { txt: `Precios vencidos hace ${-d} día${d === -1 ? "" : "s"}`, cls: "text-destructive border-destructive/40 bg-destructive/10" };
  if (d <= 7) return { txt: d === 0 ? "Precios vencen hoy" : `Precios vencen en ${d} día${d === 1 ? "" : "s"}`, cls: "text-warning border-warning/40 bg-warning/10" };
  return { txt: `Precios válidos · vencen en ${d} días`, cls: "text-success border-success/40 bg-success/10" };
}

export default function SupplierOfferDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const location = useLocation();
  const [tab, setTab] = useState(location.state?.tab || null);
  const [modoEntrada, setModoEntrada] = useState("archivo");   // archivo | manual
  const { isAdmin, isAuditor } = useProcurementUser();
  const queryClient = useQueryClient();
  const [infoOpen, setInfoOpen] = useState(false);
  const [matchingSearch, setMatchingSearch] = useState("");
  const [asocFiltro, setAsocFiltro] = useState("todos");   // todos | pendientes | asociados | nuevos
  const [itemsSearch, setItemsSearch] = useState("");
  const [historyItem, setHistoryItem] = useState(null);
  const [soloDescont, setSoloDescont] = useState(false);
  const [descBusy, setDescBusy] = useState(null);
  const [newBusy, setNewBusy] = useState(() => new Set());     // ítems que se están marcando/desmarcando como Nuevo
  const [bulkNew, setBulkNew] = useState(null);                // { done, total } mientras se marcan todos
  const { toast } = useToast();

  const { data: offer, isLoading: loadingOffer } = useQuery({
    queryKey: ["supplier-offer", id],
    queryFn: () => base44.entities.SupplierOffer.filter({ id }),
    select: d => d[0],
  });

  const { data: items = [], isLoading: loadingItems } = useQuery({
    queryKey: ["offer-items-all", id],
    queryFn: async () => {
      const PAGE = 200; // MAX_PAGE_SIZE de la REAB API
      let all = [];
      let offset = 0;
      while (true) {
        const { data, total } = await base44.entities.SupplierOfferItem.filterPaginated(
          { offer_id: id },
          { orderBy: 'row_number', limit: PAGE, offset }
        );
        all = all.concat(data);
        offset += PAGE;
        if (all.length >= total || data.length < PAGE) break;
      }
      return all;
    },
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });

  const { data: matches = [] } = useQuery({
    queryKey: ["offer-matches", id],
    queryFn: () => base44.entities.OfferItemMatch.filter({ offer_id: id }, "-created_date", 5000),
    enabled: !!id,
  });

  // Almacenes configurados por el usuario
  const { data: userPrefs } = useQuery({
    queryKey: ["user-preferences"],
    queryFn: getUserPreferences,
    staleTime: 5 * 60 * 1000,
  });
  const userAlmacenes = userPrefs?.almacenes?.length
    ? userPrefs.almacenes
    : (userPrefs?.almacen ? [userPrefs.almacen] : []);

  // Ya NO se descarga el catálogo completo de los almacenes del usuario para esta vista: la propuesta solo necesita los
  // productos asociados al catálogo (se piden abajo por id_online). Si el Panel ya cargó ese catálogo, se reutiliza de la caché.
  const productsMap = useMemo(() => {
    const key = [...userAlmacenes].sort().join("\x00");
    return (key && queryClient.getQueryData(["indg-almacenes", key])?.products) || new Map();
  }, [userAlmacenes, queryClient]);

  // Derivar confirmados antes de los early returns (matches defaultea a [])
  const confirmedMatches = matches.filter(m => m.status === "confirmed");
  const matchedIdOnlines = confirmedMatches.map(m => m.internal_offer_id).filter(Boolean);

  // Map<offer_item_id, match[]> — permite múltiples matches por ítem
  const matchesByItemId = useMemo(() => {
    const map = new Map();
    confirmedMatches.forEach(m => {
      if (!map.has(m.offer_item_id)) map.set(m.offer_item_id, []);
      map.get(m.offer_item_id).push(m);
    });
    return map;
  }, [confirmedMatches]);

  // Ítems únicos que tienen al menos 1 match (para los contadores del header)
  const matchedItemIds = useMemo(() => new Set(confirmedMatches.map(m => m.offer_item_id)), [confirmedMatches]);

  // Fetch por id_online exacto — garantiza stock correcto sin importar el almacén
  const { data: matchedProductsList = [], isLoading: loadingMatchedProducts } = useQuery({
    queryKey: ["matched-products-by-id", [...matchedIdOnlines].sort().join(",")],
    queryFn: () => fetchProductsByIdOnlines(matchedIdOnlines),
    enabled: matchedIdOnlines.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  // Mapa fusionado: productsMap del usuario + productos específicos de los matches
  const mergedProductsMap = useMemo(() => {
    const merged = new Map(productsMap);
    matchedProductsList.forEach(p => {
      if (p.id_online != null) merged.set(String(p.id_online), p);
    });
    return merged;
  }, [productsMap, matchedProductsList]);

  if (loadingOffer) return <div className="p-6 space-y-3"><Skeleton className="h-8 w-64" /><Skeleton className="h-[400px] w-full" /></div>;
  if (!offer) return <div className="p-6 text-muted-foreground">Catálogo no encontrado.</div>;

  const pendingItems = items.filter(item => !matchedItemIds.has(item.id) && !item.is_new_product);
  const newItems     = items.filter(item => item.is_new_product && !matchedItemIds.has(item.id));
  const matchPct = items.length > 0 ? Math.round(((matchedItemIds.size + newItems.length) / items.length) * 100) : 0;

  const norm = (t) => String(t ?? "").toLowerCase();
  const qItems = norm(itemsSearch).trim();
  const descontCount = items.filter(i => i.discontinued).length;
  const itemsFiltrados = items.filter(i => (!soloDescont || i.discontinued) && (!qItems || norm(i.supplier_product_name).includes(qItems) || norm(i.supplier_product_code).includes(qItems)));

  // Asociación: nombre, código del proveedor o código/nombre del producto asociado; y estado (todos / pendientes / asociados / nuevos)
  const qMatch = norm(matchingSearch).trim();
  const matchingList = items.filter(item => {
    const ms = matchesByItemId.get(item.id) || [];
    const asociado = ms.length > 0, nuevo = !!item.is_new_product && !asociado;
    if (asocFiltro === "pendientes" && (asociado || nuevo)) return false;
    if (asocFiltro === "asociados" && !asociado) return false;
    if (asocFiltro === "nuevos" && !nuevo) return false;
    if (!qMatch) return true;
    return norm(item.supplier_product_name).includes(qMatch) || norm(item.supplier_product_code).includes(qMatch) ||
      ms.some(m => { const p = mergedProductsMap.get(String(m.internal_offer_id)); return norm(m.internal_product_code).includes(qMatch) || norm(m.internal_offer_id).includes(qMatch) || norm(p?.codigo).includes(qMatch) || norm(p?.nombre).includes(qMatch); });
  });

  // «Descontinuado por el proveedor»: ya no lo ofrece. Se marca a mano y se puede quitar.
  const toggleDiscontinued = async (item) => {
    setDescBusy(item.id);
    try {
      await setCatalogItemDiscontinued(item.id, !item.discontinued);
      await queryClient.invalidateQueries({ queryKey: ["offer-items-all", id] });
      toast({ title: item.discontinued ? "Producto disponible de nuevo" : "Marcado como descontinuado" });
    } catch (err) { toast({ title: "No se pudo guardar", description: friendlyError(err), variant: "destructive" }); }
    finally { setDescBusy(null); }
  };

  // «Nuevo» se pinta al instante (actualización optimista) y se guarda detrás; si el servidor falla, se deshace.
  // Antes se esperaba a recargar todos los ítems del catálogo (4–5 s) sin ninguna señal de que algo pasaba.
  const setItemsNew = (ids, val) => queryClient.setQueryData(["offer-items-all", id], (old) =>
    Array.isArray(old) ? old.map(it => (ids.has(it.id) ? { ...it, is_new_product: val } : it)) : old);
  const markBusy = (itemId, on) => setNewBusy(prev => { const n = new Set(prev); if (on) n.add(itemId); else n.delete(itemId); return n; });

  const toggleNewProduct = async (item) => {
    if (newBusy.has(item.id)) return;
    const newVal = !item.is_new_product;
    setItemsNew(new Set([item.id]), newVal);
    markBusy(item.id, true);
    try {
      await base44.entities.SupplierOfferItem.update(item.id, { is_new_product: newVal });
    } catch (err) {
      setItemsNew(new Set([item.id]), !newVal);
      toast({ title: "No se pudo guardar", description: friendlyError(err), variant: "destructive" });
    } finally { markBusy(item.id, false); }
  };

  // Marcar de una vez como Nuevos todos los que siguen sin asociar (catálogos de productos que aún no existen en TKC)
  const markAllPendingNew = async () => {
    const pend = items.filter(it => !matchedItemIds.has(it.id) && !it.is_new_product);
    if (!pend.length) return;
    if (!window.confirm(`¿Marcar como Nuevos los ${pend.length} productos sin asociar? Aparecerán en la propuesta como productos nuevos y podrás desmarcarlos uno a uno.`)) return;
    setItemsNew(new Set(pend.map(it => it.id)), true);
    setBulkNew({ done: 0, total: pend.length });
    const fallidos = [];
    let done = 0;
    const queue = [...pend];
    const worker = async () => {
      while (queue.length) {
        const it = queue.shift();
        try { await base44.entities.SupplierOfferItem.update(it.id, { is_new_product: true }); }
        catch { fallidos.push(it); }
        done++; setBulkNew({ done, total: pend.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(5, pend.length) }, worker));
    if (fallidos.length) {
      setItemsNew(new Set(fallidos.map(it => it.id)), false);
      toast({ title: `${fallidos.length} no se pudieron marcar`, description: "Vuelve a intentarlo con esos productos.", variant: "destructive" });
    } else toast({ title: `${pend.length} productos marcados como Nuevos` });
    setBulkNew(null);
    queryClient.invalidateQueries({ queryKey: ["offer-items-all", id] });
  };
  const vig = vigencia(offer.valid_until);

  const updateStatus = async (status) => {
    await base44.entities.SupplierOffer.update(offer.id, { status });
    queryClient.invalidateQueries({ queryKey: ["supplier-offer", id] });
    queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1200px] xl:max-w-[1500px] 2xl:max-w-[1900px] mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link to="/procurement/Suppliers" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-2">
            <ArrowLeft size={13} /> Volver a Proveedores
          </Link>
          <h1 className="text-xl font-bold">{offer.offer_name}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="text-sm text-muted-foreground">{offer.supplier_name}</span>
            <Badge variant="secondary" className="text-xs">{STATUS_LABELS[offer.status] || offer.status}</Badge>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${vig.cls}`}>{vig.txt}</span>
            <Badge variant="outline" className="text-xs">{offer.default_currency || "USD"}{offer.exchange_rate && offer.exchange_rate !== 1 ? ` · TC: ${offer.exchange_rate}` : ""}</Badge>
          </div>
        </div>
        <div className="flex items-center gap-2">
        {!isAuditor && <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setInfoOpen(true)}>Editar datos</Button>}
        {isAdmin && (
          <Select value={offer.status} onValueChange={updateStatus}>
            <SelectTrigger className="w-[160px] h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{STATUS_OPTS.map(s => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
          </Select>
        )}
        </div>
      </div>
      <CatalogInfoDialog open={infoOpen} onClose={() => setInfoOpen(false)} catalog={offer} />

      {/* Progress summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3 text-center">
          <p className="text-xl font-bold text-primary">{items.length}</p>
          <p className="text-xs text-muted-foreground">Ítems importados</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-xl font-bold text-success">{matchedItemIds.size}</p>
          <p className="text-xs text-muted-foreground">Asociados ({matchPct}%)</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-xl font-bold text-warning">{pendingItems.length}</p>
          <p className="text-xs text-muted-foreground">Pendientes</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-xl font-bold">{offer.valid_until ? format(new Date(offer.valid_until), "dd MMM", { locale: es }) : "—"}</p>
          <p className="text-xs text-muted-foreground">Vence</p>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={tab ?? (items.length === 0 && !isAuditor ? "import" : "items")} onValueChange={setTab}>
        <TabsList className="flex-wrap h-auto">
          {!isAuditor && <TabsTrigger value="import" className="text-xs"><Upload size={13} className="mr-1" /> Importar</TabsTrigger>}
          <TabsTrigger value="items" className="text-xs">
            <Package size={13} className="mr-1" />
            Productos{" "}
            {loadingItems
              ? <Loader2 size={11} className="animate-spin ml-0.5" />
              : `(${items.length})`
            }
          </TabsTrigger>
          <TabsTrigger value="matching" className="text-xs">
            <Link2 size={13} className="mr-1" />
            Asociación{" "}
            {loadingItems
              ? <Loader2 size={11} className="animate-spin ml-0.5" />
              : `(${matchedItemIds.size}/${items.length})`
            }
          </TabsTrigger>
          <TabsTrigger value="proposal" className="text-xs"><ShoppingCart size={13} className="mr-1" /> Propuesta & Pedido</TabsTrigger>
        </TabsList>

        {/* Import Tab */}
        <TabsContent value="import">
          <Card className="p-6">
            <h3 className="text-sm font-semibold mb-3">Cargar los productos del catálogo</h3>
            <div className="inline-flex rounded-lg border border-border p-0.5 mb-4 bg-muted/40">
              {[["archivo", "Importar archivo externo"], ["manual", "Entrada manual"]].map(([k, label]) => (
                <button key={k} type="button" onClick={() => setModoEntrada(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${modoEntrada === k ? "bg-primary/10 text-primary ring-1 ring-primary/40" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
              ))}
            </div>
            {items.length > 0 && (
              <div className="mb-4 p-3 bg-warning/10 border border-warning/20 rounded-lg text-xs text-warning">
                Este catálogo ya tiene {items.length} ítems. Lo que agregues ahora (archivo o a mano) <strong>se suma</strong> a las filas existentes sin borrarlas.
              </div>
            )}
            {modoEntrada === "archivo"
              ? <OfferImporter offer={offer}
                  // Fijar la pestaña: si no, al llegar los productos la vista salta sola a «Productos» y el resumen se cierra de golpe
                  onImported={() => { setTab("import"); queryClient.invalidateQueries({ queryKey: ["offer-items-all", id] }); }}
                  onSummaryClosed={() => setTab("items")} />
              : <ManualItemsForm offer={offer} />}
          </Card>
        </TabsContent>

        {/* Items Tab */}
        <TabsContent value="items">
          <Card className="p-4">
            {loadingItems ? (
              <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground">
                <Loader2 size={24} className="animate-spin text-primary" />
                <p className="text-sm">Cargando productos del catálogo...</p>
              </div>
            ) : (
              <>
              <div className="relative mb-3">
                <Search size={13} className="absolute left-2.5 top-2 text-muted-foreground" />
                <input value={itemsSearch} onChange={e => setItemsSearch(e.target.value)} placeholder="Buscar por nombre o código del proveedor…"
                  className="w-full pl-8 h-8 text-xs border border-input rounded-md bg-background px-3 focus:outline-none focus:ring-1 focus:ring-ring" />
                {(qItems || soloDescont) && <span className="absolute right-3 top-2 text-[10px] text-muted-foreground">{itemsFiltrados.length} de {items.length}</span>}
              </div>
              {descontCount > 0 && (
                <label className="mb-3 flex w-fit items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={soloDescont} onChange={e => setSoloDescont(e.target.checked)} className="h-3.5 w-3.5 accent-primary" />
                  Solo descontinuados ({descontCount})
                </label>
              )}
              <div className="overflow-auto max-h-[65vh]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      {["#", "Código Proveedor", "Nombre", "Formato", "Unidad", "Precio", "Mín", "Múltiplo", "Disponibilidad", "Entrega (días)", "Estado", ""].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap sticky top-0 bg-muted/80 backdrop-blur-sm z-10">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 ? (
                      <tr><td colSpan={12} className="px-3 py-8 text-center text-muted-foreground">Sin productos. Impórtalos desde un archivo o escríbelos en la pestaña <strong>Importar</strong>.</td></tr>
                    ) : itemsFiltrados.length === 0 ? (
                      <tr><td colSpan={12} className="px-3 py-8 text-center text-muted-foreground">{qItems ? <>Ningún producto coincide con «{itemsSearch}».</> : "No hay productos descontinuados."}</td></tr>
                    ) : itemsFiltrados.map((item) => {
                      const itemMatches = matchesByItemId.get(item.id) || [];
                      return (
                        <tr key={item.id} className={`border-b border-border/50 hover:bg-muted/30 ${item.discontinued ? "opacity-60" : ""}`}>
                          <td className="px-3 py-2 text-muted-foreground">{item.row_number}</td>
                          <td className="px-3 py-2 font-mono">{item.supplier_product_code || "—"}</td>
                          <td className="px-3 py-2 min-w-[180px] max-w-[260px]">
                            <span className={`block text-wrap break-words ${item.discontinued ? "line-through" : ""}`}>{item.supplier_product_name}</span>
                            {item.discontinued && <Badge variant="outline" className="mt-0.5 text-[10px] border-destructive/40 text-destructive">Descontinuado</Badge>}
                          </td>
                          <td className="px-3 py-2">{item.format || "—"}</td>
                          <td className="px-3 py-2">{item.unit || "—"}</td>
                          <td className="px-3 py-2 font-semibold">{item.currency || offer.default_currency || "USD"} {item.offered_cost?.toFixed(2) || "—"}</td>
                          <td className="px-3 py-2">{item.min_qty || 1}</td>
                          <td className="px-3 py-2">{item.pack_multiple || 1}</td>
                          <td className="px-3 py-2">{item.availability || "—"}</td>
                          <td className="px-3 py-2">{item.lead_time_days || "—"}</td>
                          <td className="px-3 py-2 min-w-[160px]">
                            {itemMatches.length > 0 ? (
                              <div className="flex flex-col gap-0.5">
                                {itemMatches.map(m => (
                                  <Badge key={m.id} variant="outline" className="text-[10px] text-success border-success w-fit">
                                    ✓ {m.internal_product_code || m.internal_offer_id || "Asociado"}
                                  </Badge>
                                ))}
                                {itemMatches.length > 1 && (
                                  <span className="text-[10px] text-info font-medium">Pack ×{itemMatches.length}</span>
                                )}
                              </div>
                            ) : (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">Sin asociar</Badge>
                            )}
                          </td>
                          <td className="px-2 py-2 whitespace-nowrap">
                            <button
                              onClick={() => setHistoryItem(item)}
                              title="Ver historial de precios"
                              className="text-muted-foreground hover:text-primary transition-colors p-1 rounded"
                            >
                              <History size={13} />
                            </button>
                            {!isAuditor && (
                              <button
                                onClick={() => toggleDiscontinued(item)}
                                disabled={descBusy === item.id}
                                title={item.discontinued ? "El proveedor lo vuelve a ofrecer" : "Marcar como descontinuado por el proveedor"}
                                aria-label={item.discontinued ? `Quitar descontinuado de ${item.supplier_product_name}` : `Marcar ${item.supplier_product_name} como descontinuado`}
                                className={`p-1 rounded transition-colors disabled:opacity-40 ${item.discontinued ? "text-destructive hover:text-primary" : "text-muted-foreground hover:text-destructive"}`}
                              >
                                {descBusy === item.id ? <Loader2 size={13} className="animate-spin" /> : item.discontinued ? <RotateCcw size={13} /> : <Ban size={13} />}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </Card>
        </TabsContent>

        {/* Matching Tab */}
        <TabsContent value="matching">
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-sm font-semibold">Asociar productos con el catálogo</h3>
              <div className="flex items-center gap-2">
                {!isAuditor && pendingItems.length > 0 && (
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!!bulkNew} onClick={markAllPendingNew}
                    title="Para catálogos con productos que todavía no existen en TKC">
                    {bulkNew
                      ? <><Loader2 size={12} className="mr-1.5 animate-spin" />Marcando {bulkNew.done}/{bulkNew.total}…</>
                      : <><Sparkles size={12} className="mr-1.5" />Marcar los {pendingItems.length} sin asociar como Nuevos</>}
                  </Button>
                )}
                <Badge variant="secondary" className="text-xs">{matchedItemIds.size} de {items.length} asociados</Badge>
              </div>
            </div>
            <div className="inline-flex flex-wrap rounded-lg border border-border p-0.5 bg-muted/40 gap-0.5">
              {[
                ["todos", "Todos", items.length, ""],
                ["pendientes", "Por asociar", pendingItems.length, "text-warning"],
                ["asociados", "Asociados", matchedItemIds.size, "text-success"],
                ["nuevos", "Nuevos", newItems.length, "text-info"],
              ].map(([k, label, n, cls]) => (
                <button key={k} type="button" onClick={() => setAsocFiltro(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${asocFiltro === k ? "bg-primary/10 text-foreground ring-1 ring-primary/40" : "text-muted-foreground hover:text-foreground"}`}>
                  {label} <span className={`font-bold ${cls}`}>{n}</span>
                </button>
              ))}
            </div>
            {loadingItems ? (
              <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground">
                <Loader2 size={24} className="animate-spin text-primary" />
                <p className="text-sm">Cargando ítems del catálogo...</p>
              </div>
            ) : items.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">Importa ítems primero desde la pestaña <strong>Importar</strong>.</p>
            ) : (
              <>
                {/* Buscador: nombre, código del proveedor o código del producto asociado */}
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-2 text-muted-foreground" />
                  <input
                    value={matchingSearch}
                    onChange={e => setMatchingSearch(e.target.value)}
                    placeholder="Buscar por nombre, código del proveedor o código del producto asociado…"
                    className="w-full pl-8 h-8 text-xs border border-input rounded-md bg-background px-3 focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
                {(qMatch || asocFiltro !== "todos") && (
                  <p className="text-[10px] text-muted-foreground -mt-1">Mostrando {matchingList.length} de {items.length} productos</p>
                )}
                {matchingList.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">Ningún producto cumple este filtro.</p>}
                <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                  {matchingList
                    .map((item) => {
                      const itemMatches = matchesByItemId.get(item.id) || [];
                      const hasMatch    = itemMatches.length > 0;
                      const isNew       = !!item.is_new_product && !hasMatch;
                      return (
                        <div key={item.id} className={`border rounded-lg p-3 space-y-2 ${isNew ? "border-warning/40 bg-warning/10 " : "border-border"}`}>
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                {hasMatch
                                  ? <CheckCircle2 size={13} className="text-success shrink-0" />
                                  : isNew
                                    ? <Sparkles size={13} className="text-warning shrink-0" />
                                    : <AlertCircle size={13} className="text-warning shrink-0" />
                                }
                                <span className="text-xs font-semibold">{item.supplier_product_name}</span>
                                {item.supplier_product_code && <Badge variant="secondary" className="text-[10px]">{item.supplier_product_code}</Badge>}
                                {isNew && (
                                  <span className="text-[10px] bg-warning/15 text-warning px-1.5 py-0.5 rounded-full font-semibold">
                                    NUEVO
                                  </span>
                                )}
                                {itemMatches.length > 1 && (
                                  <span className="text-[10px] bg-info/15 text-info px-1.5 py-0.5 rounded-full font-medium">
                                    Pack ×{itemMatches.length}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-muted-foreground ml-5">{item.currency || offer.default_currency || "USD"} {item.offered_cost?.toFixed(2)} · Mín: {item.min_qty} · Múlt: {item.pack_multiple}</p>
                            </div>
                            {/* Botón marcar/desmarcar como Nuevo — solo para ítems sin match */}
                            {!hasMatch && !isAuditor && (
                              <button
                                onClick={() => toggleNewProduct(item)}
                                disabled={newBusy.has(item.id) || !!bulkNew}
                                className={`ml-2 disabled:opacity-70 flex-shrink-0 flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border transition-colors ${
                                  isNew
                                    ? "border-warning/60 text-warning bg-warning/15 hover:bg-warning/25 "
                                    : "border-border text-muted-foreground hover:border-warning/60 hover:text-warning"
                                }`}
                              >
                                {newBusy.has(item.id)
                                  ? <><Loader2 size={9} className="animate-spin" /> Guardando…</>
                                  : isNew ? <><X size={9} /> Desmarcar</> : <><Sparkles size={9} /> Marcar como Nuevo</>}
                              </button>
                            )}
                          </div>
                          {/* ProductMatcher solo para ítems que no están marcados como Nuevo */}
                          {!isNew && !isAuditor && (
                            <ProductMatcher
                              offerItem={item}
                              existingMatches={itemMatches}
                              onMatched={() => queryClient.invalidateQueries({ queryKey: ["offer-matches", id] })}
                            />
                          )}
                          {isNew && (
                            <p className="text-[10px] text-warning ml-5">
                              Este ítem aparecerá en la Propuesta de Compra como Producto Nuevo — el comercial define la cantidad.
                            </p>
                          )}
                        </div>
                      );
                    })}
                </div>
              </>
            )}
          </Card>
        </TabsContent>

        {/* Proposal Tab */}
        <TabsContent value="proposal">
          <Card className="p-4">
            <div className="mb-4">
              <h3 className="text-sm font-semibold">Propuesta de Compra y Decisión Manual</h3>
              <p className="text-xs text-muted-foreground mt-1">
                El sistema sugiere cantidades basadas en stock mínimo y existencia actual. Tú decides la cantidad final.
              </p>
            </div>
            {loadingItems ? (
              <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground">
                <Loader2 size={24} className="animate-spin text-primary" />
                <p className="text-sm">Cargando ítems del pedido...</p>
              </div>
            ) : loadingMatchedProducts ? (
              <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground">
                <Loader2 size={24} className="animate-spin text-primary" />
                <p className="text-sm">Cargando el stock de los productos del catálogo...</p>
              </div>
            ) : (
              <ProposalTable
                offer={offer}
                matches={confirmedMatches}
                offerItems={items}
                internalOffers={mergedProductsMap}
                newItems={newItems}
                onOrderCreated={() => {}}
              />
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <PriceHistoryModal
        open={!!historyItem}
        onClose={() => setHistoryItem(null)}
        item={historyItem}
      />
    </div>
  );
}