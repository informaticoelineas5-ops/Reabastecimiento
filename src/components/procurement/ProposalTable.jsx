import React, { useState, useMemo, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { finalizePurchaseOrder } from "@/api/reabApiClient";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShoppingCart, Info, Sparkles, Loader2, HelpCircle, Star, Search, ArrowUp, ArrowDown, ChevronsUpDown, X, Pin, PinOff } from "lucide-react";
import ColumnChooser from "@/components/common/ColumnChooser";
import { useColumnLayout } from "@/hooks/useColumnLayout";
import { useWarehouseBreakdown, useMyWarehouseContext } from "@/hooks/useWarehouseBreakdown";
import { OtherStockCell } from "@/components/product/WarehouseBreakdown";
import { summarizeBreakdown, fmtN } from "@/utils/warehouseBreakdown";
import MultiFilterPopover from "@/components/common/MultiFilterPopover";
import IndicesHelpModal from "@/components/IndicesHelpModal";
import ProductDetailSheet from "@/components/product/ProductDetailSheet";
import { useToast } from "@/components/ui/use-toast";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { friendlyError } from "@/utils/apiErrors";
import { nextSort, sortRows } from "@/utils/tableSort";
import { useNavigate } from "react-router-dom";
import { fetchSalesIndicesByIds, computeIndiceAvg } from "@/api/salesIndicesClient";
import { fetchVmByIdTiendas } from "@/api/indgApSubClient";
import { diasSinVender, textoUltimaVenta, esEsporadico, detalleVm, quiebreMesAnterior, tendencia, TENDENCIA_ICONO, TENDENCIA_CLASE } from "@/utils/ventasMes";
import { getUserPreferences, SELECTABLE_INDICES, DEFAULT_SELECTED_INDICES } from "@/api/userPreferencesClient";
import { joinNotes } from "@/lib/orderMeta";
import WhoElseHasIt from "@/components/procurement/WhoElseHasIt";

// Orden por defecto de las columnas de la propuesta (el usuario puede ocultarlas y reordenarlas)
const DEFAULT_ORDER = [
  "cant", "img", "nombre", "codTkc", "stock", "exOtros", "exGlobal", "estado", "upc", "pOferta", "pCosto", "subtotal",
  "codProv", "idTienda", "almacen", "indice", "promMayor0", "promTodos", "ultVenta", "tend",
  ...SELECTABLE_INDICES.map(i => `idx:${i.key}`), "sMin", "sMax", "sugerido",
];

// ── Borrador de la propuesta: lo que el comercial va decidiendo se guarda en este navegador (clave por oferta) para no
// perderlo si sale de la oferta sin querer. Se borra al generar el pedido o al descartarlo, y caduca a los 14 días. ──
const DRAFT_PREFIX = "reab_proposal_draft_v1:";
const DRAFT_TTL = 14 * 24 * 3600 * 1000;
function readDraft(offerId) {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_PREFIX + offerId) || "null");
    if (!d || Date.now() - d.savedAt > DRAFT_TTL) { localStorage.removeItem(DRAFT_PREFIX + offerId); return null; }
    return d;
  } catch { return null; }
}
function writeDraft(offerId, d) { try { localStorage.setItem(DRAFT_PREFIX + offerId, JSON.stringify({ ...d, savedAt: Date.now() })); } catch { /* sin almacenamiento */ } }
function clearDraft(offerId) { try { localStorage.removeItem(DRAFT_PREFIX + offerId); } catch { /* sin almacenamiento */ } }

const DIAS_MIN_OPTIONS = [7, 15, 30, 45, 60];
const DIAS_MAX_OPTIONS = [45, 60, 90, 120];

export function ceilToMultiple(value, multiple) {
  if (!multiple || multiple <= 1) return Math.ceil(value);
  return Math.ceil(value / multiple) * multiple;
}

export function calcEstadoStock(ef, stockMin, stockMax, indice) {
  if (!indice || indice === 0) return "SIN VENTAS";
  if (ef === 0)       return "AGOTADO";
  if (ef <= stockMin) return "DÉFICIT";
  if (ef > stockMax)  return "EXCESO";
  return "GARANTIZADO";
}

export const ESTADO_STYLES = {
  "AGOTADO":    "bg-destructive/15 text-destructive border-destructive/25",
  "DÉFICIT":    "bg-urgent/15 text-urgent border-urgent/25",
  "GARANTIZADO":"bg-success/15 text-success border-success/25",
  "EXCESO":     "bg-info/15 text-info border-info/25",
  "SIN VENTAS": "bg-muted/60 text-muted-foreground border-border",
};

export function getSuggestedStyle(qty) {
  if (qty > 0) return "bg-success/10 text-success border border-success/25 font-bold";
  if (qty < 0) return "bg-destructive/10 text-destructive border border-destructive/25 font-bold";
  return "text-muted-foreground";
}

function getWarnings(qty, minQty, packMultiple) {
  const w = [];
  if (qty > 0 && qty < minQty) w.push(`Mín: ${minQty}`);
  if (packMultiple > 1 && qty > 0 && qty % packMultiple !== 0) w.push(`Múlt: ${packMultiple}`);
  return w;
}

// Muestra solo el número entre paréntesis del almacén, excepto excepciones conocidas
const ALMACEN_FULL_NAMES = ["latino", "mérida", "merida", "insumos"];
export function formatAlmacen(name) {
  if (!name || name === "—") return name;
  if (ALMACEN_FULL_NAMES.some(k => name.toLowerCase().includes(k))) return name;
  const m = name.match(/\((\d+)\)/);
  return m ? m[1] : name;
}

export default function ProposalTable({ offer, matches, offerItems, internalOffers, newItems = [], onOrderCreated }) {
  const { toast }   = useToast();
  const { isAuditor } = useProcurementUser();   // el auditor revisa la propuesta pero no genera pedidos
  const queryClient = useQueryClient();
  const navigate    = useNavigate();

  const draft0 = useMemo(() => readDraft(offer.id), [offer.id]);   // se lee una sola vez al abrir la oferta
  const [restoredAt, setRestoredAt] = useState(draft0?.savedAt ?? null);
  const [diasMin, setDiasMin] = useState(draft0?.diasMin ?? 30);
  const [diasMax, setDiasMax] = useState(draft0?.diasMax ?? 90);
  const [creating, setCreating] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  const offerIds = useMemo(() =>
    [...new Set(matches.map(m => m.internal_offer_id).filter(Boolean).map(String))],
    [matches]
  );

  const { data: salesMap = new Map(), isFetching: loadingSales } = useQuery({
    queryKey:  ["sales-indices-db", offerIds],
    queryFn:   () => fetchSalesIndicesByIds(offerIds),
    staleTime: 30 * 60 * 1000,
    enabled:   offerIds.length > 0,
  });

  // Ventas por mes (campos vm*): consulta aparte y opcional, la tabla no la espera
  const { data: vmMap = new Map() } = useQuery({
    queryKey:  ["vm-by-ids", [...offerIds].sort()],
    queryFn:   () => fetchVmByIdTiendas(offerIds),
    staleTime: 10 * 60 * 1000,
    enabled:   offerIds.length > 0,
    meta:      { silent: true },
  });
  const vmOf = (r) => vmMap.get(String(r.idTienda)) ?? null;

  // Panel lateral con la ficha del producto (igual que en Panel de Control, Catálogo o Alertas)
  const [detailProduct, setDetailProduct] = useState(null);
  const openDetail = (r) => {
    const base = r.product ?? { nombre: r.name, codigo: r.code, proveedor: r.almacen, precio: r.precioCosto, cantidad: r.currentStock };
    const vm = vmMap.get(String(r.idTienda)) ?? null;
    setDetailProduct({
      ...base,
      id_online: r.idTienda,
      cantidad: base.cantidad ?? r.currentStock,
      indices: r.salesData ? { ...r.salesData, vm: vm ?? r.salesData.vm ?? null } : (vm ? { vm } : base.indices),
    });
  };

  const { data: userPrefs } = useQuery({
    queryKey:  ["user-preferences"],
    queryFn:   getUserPreferences,
    staleTime: 5 * 60 * 1000,
  });

  const selectedIndices = useMemo(() => {
    const keys = userPrefs?.selected_indices?.length
      ? userPrefs.selected_indices
      : DEFAULT_SELECTED_INDICES;
    return keys.map(k => SELECTABLE_INDICES.find(i => i.key === k)).filter(Boolean);
  }, [userPrefs]);

  const selectedKeys = useMemo(
    () => selectedIndices.map(i => i.key),
    [selectedIndices]
  );

  const rows = useMemo(() => {
    return matches
      .filter((m) => m.status === "confirmed")
      .map((match) => {
        const item     = offerItems.find((i) => i.id === match.offer_item_id);
        const internal = internalOffers.get
          ? internalOffers.get(String(match.internal_offer_id))
          : internalOffers.find?.((o) => o.id === match.internal_offer_id);

        const ef        = internal?.cantidad ?? internal?.existencia_fisica ?? 0;
        const extId     = String(match.internal_offer_id ?? "");
        const salesData = extId ? salesMap.get(extId) : null;
        const indice    = computeIndiceAvg(salesData, selectedKeys) ?? 0;

        const minQty       = item?.min_qty      ?? 1;
        const packMultiple = item?.pack_multiple ?? 1;
        const upc          = packMultiple > 1 ? packMultiple : 1;

        const stockMin = indice > 0 ? ceilToMultiple(indice * diasMin, upc) : 0;
        const stockMax = indice > 0 ? ceilToMultiple(indice * diasMax, upc) : 0;

        const estadoStock = calcEstadoStock(ef, stockMin, stockMax, indice);

        // Propuesta sin clamp — permite negativo (exceso) igual que el Excel
        let suggestedQty = 0;
        if (indice > 0) {
          const rawTarget = indice * diasMax;
          const rawDiff   = ef < rawTarget ? rawTarget - ef : stockMax - ef;
          suggestedQty    = ceilToMultiple(rawDiff, upc);
        }

        return {
          matchId:       match.id,
          itemId:        match.offer_item_id,
          supplierCode:  item?.supplier_product_code || "—",
          supplierName:  item?.supplier_product_name || "",
          discontinued:  !!item?.discontinued,
          idTienda:      match.internal_offer_id || "—",
          code:          match.internal_product_code || "—",
          name:          match.internal_product_name || item?.supplier_product_name || "",
          foto:          internal?.fotos?.[0]?.foto ?? null,
          product:       internal ?? null,
          salesData,
          almacen:       internal?.proveedor || "—",
          unitCost:      item?.offered_cost ?? 0,
          precioCosto:   internal?.precio ?? null,
          currency:      item?.currency || offer.default_currency || "USD",
          minQty,
          packMultiple,
          currentStock:  ef,
          indice,
          stockMin,
          stockMax,
          estadoStock,
          suggestedQty,
        };
      });
  }, [matches, offerItems, internalOffers, offer, diasMin, diasMax, salesMap, selectedKeys]);

  // Existencia en el resto de almacenes y global (el mismo código tiene un Id Tienda distinto en cada almacén)
  const { mineKeys: myWarehouseKeys } = useMyWarehouseContext();
  const rowCodes = useMemo(() => rows.map(r => r.code), [rows]);
  const { data: whData, isFetching: loadingWh } = useWarehouseBreakdown(rowCodes);
  const whByMatch = useMemo(() => {
    const m = new Map();
    if (!whData) return m;
    for (const r of rows) {
      const list = whData.get(String(r.code).trim());
      if (list?.length) m.set(r.matchId, summarizeBreakdown(list, [...myWarehouseKeys, r.product?.almacenKey].filter(Boolean), selectedKeys));
    }
    return m;
  }, [whData, rows, myWarehouseKeys, selectedKeys]);

  const [decisions, setDecisions] = useState(draft0?.decisions ?? {});
  const [newDecisions, setNewDecisions] = useState(draft0?.newDecisions ?? {});

  useEffect(() => {
    setNewDecisions(prev => {
      const next = { ...prev };
      newItems.forEach(item => {
        if (!next[item.id]) next[item.id] = { finalQty: item.min_qty || 1, included: true };
      });
      return next;
    });
  }, [newItems]);

  useEffect(() => {
    setDecisions((prev) => {
      const next = { ...prev };
      // La Cant. Final repite la Prop. Pedido y la sigue si esta cambia (carga de índices, días, etc.)
      // mientras el usuario no la haya modificado a mano
      rows.forEach((r) => {
        const sug = Math.max(0, r.suggestedQty);
        const cur = next[r.matchId];
        if (!cur) next[r.matchId] = { finalQty: sug, included: true };
        else if (!cur.edited && cur.finalQty !== sug) next[r.matchId] = { ...cur, finalQty: sug };
      });
      return next;
    });
  }, [rows]);

  useEffect(() => {
    const worth =
      Object.values(decisions).some(d => d?.edited || d?.included === false) ||
      newItems.some(i => { const d = newDecisions[i.id]; return d && (d.included === false || d.finalQty !== (i.min_qty || 1)); }) ||
      diasMin !== 30 || diasMax !== 90;
    const tm = setTimeout(() => {
      if (worth) writeDraft(offer.id, { decisions, newDecisions, diasMin, diasMax });
      else clearDraft(offer.id);
    }, 600);
    return () => clearTimeout(tm);
  }, [decisions, newDecisions, diasMin, diasMax, newItems, offer.id]);

  const discardDraft = () => {
    clearDraft(offer.id);
    setDecisions({}); setNewDecisions({}); setDiasMin(30); setDiasMax(90); setRestoredAt(null);
  };

  const update = (matchId, field, value) =>
    setDecisions((prev) => ({
      ...prev,
      [matchId]: { ...prev[matchId], [field]: value, ...(field === "finalQty" ? { edited: true } : {}) },
    }));

  const includedRows = rows.filter(
    (r) => decisions[r.matchId]?.included && (decisions[r.matchId]?.finalQty || 0) > 0
  );
  const includedNewItems = newItems.filter(
    (item) => newDecisions[item.id]?.included && (newDecisions[item.id]?.finalQty || 0) > 0
  );
  const totalAmount =
    includedRows.reduce((sum, r) => sum + (decisions[r.matchId]?.finalQty || 0) * r.unitCost, 0) +
    includedNewItems.reduce((sum, item) => sum + (newDecisions[item.id]?.finalQty || 0) * (item.offered_cost || 0), 0);

  const handleCreate = async () => {
    if (includedRows.length === 0 && includedNewItems.length === 0) {
      toast({ title: "Sin productos", description: "Selecciona al menos un producto con cantidad > 0.", variant: "destructive" });
      return;
    }
    setCreating(true);
    let order = null;
    try {
      const orderBase = {
        // supplier_id del catálogo: sin él, la Oferta del pedido no se puede registrar (422) — BACKEND_11 §2
        supplier_id:   offer.supplier_id ?? null,
        supplier_name: offer.supplier_name,
        offer_id:      offer.id,
        offer_name:    offer.offer_name,
        // El pedido nace en «borrador» (el estado y `created_by` los fija el servidor; el comercial lo envía a IC después)
        currency:      offer.default_currency || "USD",
        exchange_rate: offer.exchange_rate || 1,
        total_amount:  totalAmount,
        total_items:   includedRows.length + includedNewItems.length,
      };
      // Criterio con el que el comercial armó las cantidades (para que el analista lo vea): índices elegidos y cobertura
      const notes = joinNotes("", { v: 1, cfg: { indices: selectedKeys, min: diasMin, max: diasMax } });
      try { order = await base44.entities.PurchaseOrder.create({ ...orderBase, notes }); }
      catch (e) { if (e?.status === 422) order = await base44.entities.PurchaseOrder.create(orderBase); else throw e; }

      const orderItems = includedRows.map((r) => {
        const d = decisions[r.matchId];
        return {
          purchase_order_id:     order.id,
          order_id:              order.id,
          cantidad:              d.finalQty,
          precio_unitario:       r.unitCost,
          offer_item_id:         r.itemId,
          internal_offer_id:     r.idTienda,
          internal_product_code: r.code,
          supplier_product_code: r.supplierCode !== "—" ? r.supplierCode : null,
          product_name:          r.supplierName || r.name,
          supplier_product_name: r.supplierName || null,
          unit_cost:             r.unitCost,
          currency:              r.currency,
          min_qty:               r.minQty,
          pack_multiple:         r.packMultiple,
          current_stock:         r.currentStock,
          suggested_qty:         r.suggestedQty,
          final_qty:             d.finalQty,
          status:                "included",
          is_new_product:        false,
        };
      });

      // Productos Nuevos — sin asociación interna, cantidad decidida por el comercial
      const newOrderItems = includedNewItems.map((item) => {
        const d = newDecisions[item.id];
        return {
          purchase_order_id:     order.id,
          order_id:              order.id,
          cantidad:              d.finalQty,
          precio_unitario:       item.offered_cost || 0,
          offer_item_id:         item.id,
          internal_offer_id:     null,
          internal_product_code: null,
          supplier_product_code: item.supplier_product_code || null,
          product_name:          item.supplier_product_name || item.supplier_product_code || "Producto Nuevo",
          supplier_product_name: item.supplier_product_name || null,
          unit_cost:             item.offered_cost || 0,
          currency:              item.currency || offer.default_currency || "USD",
          min_qty:               item.min_qty || 1,
          pack_multiple:         item.pack_multiple || 1,
          current_stock:         0,
          suggested_qty:         0,
          final_qty:             d.finalQty,
          status:                "included",
          is_new_product:        true,
        };
      });

      await base44.entities.PurchaseOrderItem.bulkCreate([...orderItems, ...newOrderItems]);
      await finalizePurchaseOrder(order.id);   // solo recalcula totales; queda en borrador
      // Marcar la oferta como «con pedido» es secundario: si falla, el pedido ya está bien creado
      try { await base44.entities.SupplierOffer.update(offer.id, { status: "ordered" }); } catch (e) { console.warn("[pedido] no se pudo marcar la oferta:", e?.message); }
      queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });

      clearDraft(offer.id);
      toast({ title: "Pedido generado", description: `Pedido creado con ${includedRows.length + includedNewItems.length} productos.` });
      onOrderCreated?.();
      navigate(`/procurement/PurchaseOrderDetail/${order.id}`);
    } catch (err) {
      // Si el pedido se creó pero sus líneas no, se intenta retirar el pedido vacío para no dejar basura en la lista
      let limpieza = "";
      if (order?.id) {
        try { await base44.entities.PurchaseOrder.delete(order.id); limpieza = " El pedido incompleto se descartó; puedes volver a intentarlo."; }
        catch { limpieza = " Quedó un pedido incompleto en «Pedidos de Compra»: elimínalo antes de volver a intentarlo."; }
        queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      }
      toast({ title: "No se pudo generar el pedido", description: friendlyError(err) + limpieza, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  // ── Filtros (solo afectan lo que se ve; los totales y el pedido cuentan todo lo seleccionado) ──
  const [search,   setSearch]   = useState("");
  const [fEstado,  setFEstado]  = useState([]);
  const [fAlmacen, setFAlmacen] = useState([]);
  const [fCat,     setFCat]     = useState([]);
  const [stockMode, setStockMode] = useState("all");   // all | con | sin
  const [soloSel,  setSoloSel]  = useState(false);

  const opcionesEstado  = useMemo(() => [...new Set(rows.map(r => r.estadoStock))].sort(), [rows]);
  const opcionesAlmacen = useMemo(() => [...new Set(rows.map(r => r.almacen).filter(a => a && a !== "—"))].sort().map(a => ({ value: a, label: formatAlmacen(a) === a ? a : `${formatAlmacen(a)} · ${a}` })), [rows]);
  const opcionesCat     = useMemo(() => [...new Set(rows.map(r => r.salesData?.categoriaVentas).filter(Boolean))].sort(), [rows]);

  const q = search.trim().toLowerCase();
  const visibleRows = useMemo(() => rows.filter(r => {
    if (q && !`${r.name} ${r.supplierName} ${r.supplierCode} ${r.code} ${r.idTienda}`.toLowerCase().includes(q)) return false;
    if (fEstado.length  && !fEstado.includes(r.estadoStock)) return false;
    if (fAlmacen.length && !fAlmacen.includes(r.almacen)) return false;
    if (fCat.length     && !fCat.includes(r.salesData?.categoriaVentas)) return false;
    if (stockMode === "con" && !(r.currentStock > 0)) return false;
    if (stockMode === "sin" && r.currentStock > 0) return false;
    if (soloSel && !decisions[r.matchId]?.included) return false;
    return true;
  }), [rows, q, fEstado, fAlmacen, fCat, stockMode, soloSel, decisions]);
  const visibleNewItems = useMemo(() => newItems.filter(i => {
    if (q && !`${i.supplier_product_name ?? ""} ${i.supplier_product_code ?? ""}`.toLowerCase().includes(q)) return false;
    if (soloSel && !newDecisions[i.id]?.included) return false;
    return true;
  }), [newItems, q, soloSel, newDecisions]);
  const hayFiltros = !!q || fEstado.length > 0 || fAlmacen.length > 0 || fCat.length > 0 || stockMode !== "all" || soloSel;
  // Orden: por defecto de mayor a menor I.AVG. Solo cambia el orden en pantalla; no toca totales ni selección.
  const [sort, setSort] = useState({ key: "indice", dir: "desc" });
  const sortValue = (r, key) => {
    switch (key) {
      case "stock":     return r.currentStock;
      case "indice":    return r.indice > 0 ? r.indice : null;
      case "promMayor0": return r.salesData?.prom_ventas_diario_mayor_0 ?? null;
      case "promTodos":  return r.salesData?.prom_ventas_diario_todos ?? null;
      case "ultVenta":  return diasSinVender(vmOf(r));
      case "tend":      return tendencia(vmOf(r))?.pct ?? null;
      case "stockMin":  return r.stockMin || null;
      case "stockMax":  return r.stockMax || null;
      case "estado":    return r.estadoStock;
      case "sugerido":  return r.suggestedQty;
      case "nombre":    return r.name;
      default:          return null;
    }
  };
  const sortedRows = useMemo(() => sortRows(visibleRows, sort, sortValue), [visibleRows, sort, vmMap]);  
  const toggleSort = (key, numeric) => setSort(prev => nextSort(prev, key, numeric));
  const sortLabel = (key, numeric, label) => (
    <button type="button" onClick={() => toggleSort(key, numeric)} className="inline-flex items-center gap-0.5 hover:text-foreground">
      {label}
      {sort.key === key ? (sort.dir === "asc" ? <ArrowUp size={10} /> : <ArrowDown size={10} />) : <ChevronsUpDown size={10} className="opacity-30" />}
    </button>
  );

  // Selección masiva. «Filtrados» = lo que cumple los filtros actuales; «Todos» ignora los filtros.
  const setIncluded = (rowList, newList, val) => {
    if (rowList.length) setDecisions(prev => {
      const next = { ...prev };
      rowList.forEach(r => { next[r.matchId] = { finalQty: Math.max(0, r.suggestedQty), ...next[r.matchId], included: val }; });
      return next;
    });
    if (newList.length) setNewDecisions(prev => {
      const next = { ...prev };
      newList.forEach(i => { next[i.id] = { finalQty: i.min_qty || 1, ...next[i.id], included: val }; });
      return next;
    });
  };
  const marcados = rows.filter(r => decisions[r.matchId]?.included).length + newItems.filter(i => newDecisions[i.id]?.included).length;
  const totalFilas = rows.length + newItems.length;
  const limpiarFiltros = () => { setSearch(""); setFEstado([]); setFAlmacen([]); setFCat([]); setStockMode("all"); setSoloSel(false); };


  // ── Cambio de precio frente a la oferta anterior (último registro del historial de cada ítem) ──
  const itemIdsAll = useMemo(() => [...new Set([...rows.map(r => r.itemId), ...newItems.map(i => i.id)].filter(Boolean))], [rows, newItems]);
  const { data: priceMoves = new Map() } = useQuery({
    queryKey: ["offer-price-moves", itemIdsAll],
    queryFn: async () => {
      const out = new Map();
      for (let i = 0; i < itemIdsAll.length; i += 80) {
        const hist = await base44.entities.OfferItemPriceHistory.filter({ offer_item_id: itemIdsAll.slice(i, i + 80) }, "-changed_at", 200);
        for (const h of hist) if (!out.has(h.offer_item_id) && h.old_cost != null && h.new_cost != null) out.set(h.offer_item_id, { old: h.old_cost, now: h.new_cost });
      }
      return out;
    },
    enabled: itemIdsAll.length > 0, staleTime: 10 * 60 * 1000, meta: { silent: true },
  });
  const PriceMove = ({ itemId }) => {
    const m = priceMoves.get(itemId);
    if (!m || m.old === m.now) return null;
    const up = m.now > m.old;
    const pct = m.old ? Math.abs(((m.now - m.old) / m.old) * 100).toFixed(1) : null;
    return (
      <span className={`ml-1 inline-flex items-center gap-0.5 text-[10px] font-semibold ${up ? "text-destructive" : "text-success"}`}
        title={`Antes ${m.old.toFixed(2)} → ahora ${m.now.toFixed(2)}`}>
        {up ? <ArrowUp size={10} /> : <ArrowDown size={10} />}{pct ? `${pct}%` : ""}
      </span>
    );
  };

  // ── Columnas: orden y visibles por usuario; «fijar» deja pegadas a la izquierda las primeras ──
  const { user: me } = useProcurementUser();
  const { order: colOrder, hidden: colHidden, change: changeLayout } = useColumnLayout("propuesta-pedido-columnas", me?.email ?? "", DEFAULT_ORDER);
  const [fijar, setFijar] = useState(() => { try { return localStorage.getItem("reab_propuesta_fijar") === "1"; } catch { return false; } });
  const toggleFijar = () => setFijar(v => { const n = !v; try { localStorage.setItem("reab_propuesta_fijar", n ? "1" : "0"); } catch { /* sin almacenamiento */ } return n; });

  const money = (r, v) => `${r.currency} ${Number(v).toFixed(2)}`;
  const idxFmt = (v) => (v != null ? (v >= 1 ? Math.round(v) : v.toFixed(3)) : "—");
  const ALL_COLS = [
    { id: "sel", label: "Marcar", fixed: true, w: 34, align: "left",
      header: () => (
        <input type="checkbox" className="rounded"
          title={visibleRows.every(r => decisions[r.matchId]?.included) ? "Desmarcar todos los visibles" : "Marcar todos los visibles"}
          checked={visibleRows.length > 0 && visibleRows.every(r => decisions[r.matchId]?.included)}
          ref={el => { if (el) el.indeterminate = visibleRows.some(r => decisions[r.matchId]?.included) && !visibleRows.every(r => decisions[r.matchId]?.included); }}
          onChange={e => {
            const val = e.target.checked;
            setDecisions(prev => { const next = { ...prev }; visibleRows.forEach(r => { next[r.matchId] = { ...next[r.matchId], included: val }; }); return next; });
          }} />),
      cell: ({ r, d }) => <input type="checkbox" checked={!!d.included} onChange={(e) => update(r.matchId, "included", e.target.checked)} className="rounded" /> },
    { id: "cant", label: "Cant. Final", w: 104, align: "center", hdrCls: "text-primary",
      header: () => "Cant. Final ✍",
      cell: ({ r, d, warnings, isOverride }) => (
        <div className="flex flex-col items-center gap-0.5">
          <Input type="number" min={0} value={d.finalQty ?? ""}
            onChange={(e) => update(r.matchId, "finalQty", parseInt(e.target.value) || 0)} disabled={!d.included}
            className={`h-7 w-20 text-center text-xs ${warnings.length ? "border-warning/60" : ""} ${isOverride ? "border-primary bg-primary/5 font-bold" : ""}`} />
          {warnings.map((w, i) => <span key={i} className="text-warning text-[10px]">{w}</span>)}
        </div>) },
    { id: "img", label: "Imagen", w: 56, align: "center",
      header: () => "Imagen",
      cell: ({ r }) => r.foto ? (
        <img src={r.foto} alt="" className="h-10 w-10 rounded object-cover cursor-zoom-in border border-border/50 mx-auto"
          onMouseEnter={(e) => { const rect = e.currentTarget.getBoundingClientRect(); setPhotoPreview({ url: r.foto, name: r.name, x: rect.right + 8, y: rect.top }); }}
          onMouseLeave={() => setPhotoPreview(null)} />
      ) : <span className="text-muted-foreground/50">—</span> },
    { id: "nombre", label: "Nombre TKC", w: 230, align: "left", nowrap: false,
      header: () => sortLabel("nombre", false, "Nombre TKC"),
      cell: ({ r }) => (
        <div className="max-w-[300px]">
          <p className="font-medium text-wrap break-words" title={r.name}>{r.name}</p>
          {r.discontinued && <span className="text-[10px] font-semibold text-destructive" title="El proveedor marcó este producto como descontinuado en el catálogo">Descontinuado por el proveedor</span>}
          <WhoElseHasIt code={r.code} name={r.name} supplierCode={r.supplierCode} storeId={r.idTienda} className="-ml-1" />
        </div>
      ) },
    { id: "codTkc", label: "Cód. Prod. TKC", align: "left", header: () => "Cód. Prod. TKC",
      cell: ({ r }) => <span className="font-mono text-primary font-semibold whitespace-nowrap">{r.code}</span> },
    { id: "stock", label: "Stock", align: "right", title: "Existencia actual · clic para ordenar",
      header: () => sortLabel("stock", true, "Stock"), cell: ({ r }) => <span className="font-semibold">{r.currentStock}</span> },
    { id: "exOtros", label: "Otros almacenes", align: "right", title: "Existencia en los demás almacenes (clic: desglose por almacén). «cubre» = lo que hay en otros almacenes alcanza para lo propuesto",
      header: () => "Otros alm.", cell: ({ r }) => <OtherStockCell summary={whByMatch.get(r.matchId)} loading={loadingWh && !whData} qty={Math.max(0, r.suggestedQty)} /> },
    { id: "exGlobal", label: "Existencia global", align: "right", title: "Existencia global: suma de todos los almacenes",
      header: () => "Global", cell: ({ r }) => { const s = whByMatch.get(r.matchId); return <span className="tabular-nums text-muted-foreground">{s ? fmtN(s.global) : "—"}</span>; } },
    { id: "estado", label: "Estado", align: "center", title: "Estado del stock · clic para ordenar",
      header: () => sortLabel("estado", false, "Estado"),
      cell: ({ r }) => <Badge className={`text-[10px] px-1.5 py-0 border ${ESTADO_STYLES[r.estadoStock] ?? "bg-muted/60 text-muted-foreground border-border"}`}>{r.estadoStock}</Badge> },
    { id: "upc", label: "U/Caja", align: "right", title: "Unidades por caja (del catálogo del proveedor; 1 si no viene)",
      header: () => "U/Caja", cell: ({ r }) => <span className="text-muted-foreground">{r.packMultiple > 1 ? r.packMultiple : 1}</span> },
    { id: "pOferta", label: "P. Catálogo", align: "right", header: () => "💰 P. Catálogo",
      cell: ({ r }) => <span className="whitespace-nowrap">{money(r, r.unitCost)}<PriceMove itemId={r.itemId} /></span> },
    { id: "pCosto", label: "P. Costo TKC", align: "right", header: () => "💰 P. Costo TKC",
      cell: ({ r }) => <span className="text-muted-foreground whitespace-nowrap">{r.precioCosto != null ? money(r, r.precioCosto) : "—"}</span> },
    { id: "subtotal", label: "Subtotal", align: "right", header: () => "Subtotal",
      cell: ({ r, subtotal }) => <span className="font-semibold whitespace-nowrap">{money(r, subtotal)}</span> },
    { id: "codProv", label: "COD PROV", align: "left", header: () => "COD PROV", cell: ({ r }) => <span className="font-mono text-muted-foreground whitespace-nowrap">{r.supplierCode}</span> },
    { id: "idTienda", label: "ID Tienda", align: "left", header: () => "ID Tienda", cell: ({ r }) => <span className="font-mono whitespace-nowrap">{r.idTienda}</span> },
    { id: "almacen", label: "No. Almacén", align: "center", header: () => "No. Almacén",
      cell: ({ r }) => <span className="text-[10px] text-muted-foreground" title={r.almacen}>{formatAlmacen(r.almacen)}</span> },
    { id: "indice", label: "I.AVG", align: "right", title: "Índice promedio de ventas diarias (fórmula) · clic para ordenar",
      header: () => sortLabel("indice", true, "I.AVG"), cell: ({ r }) => <span className="font-mono text-muted-foreground">{r.indice > 0 ? idxFmt(r.indice) : "—"}</span> },
    { id: "promMayor0", label: "Vende/día", align: "right", title: "Vende por día de venta: promedio de los días que sí vende · clic para ordenar",
      header: () => sortLabel("promMayor0", true, "Vende/día"),
      cell: ({ r }) => { const v = r.salesData?.prom_ventas_diario_mayor_0; return <span className="font-mono text-muted-foreground">{v != null && v > 0 ? Math.ceil(v) : "—"}</span>; } },
    { id: "promTodos", label: "Prom. real", align: "right", title: "Promedio diario real: cuenta también los días sin ventas · clic para ordenar",
      header: () => sortLabel("promTodos", true, "Prom. real"),
      cell: ({ r }) => { const v = r.salesData?.prom_ventas_diario_todos; return <span className="font-mono text-muted-foreground">{v != null && v > 0 ? Math.ceil(v) : "—"}</span>; } },
    { id: "ultVenta", label: "Últ. venta", align: "right", title: "Cuándo se vendió por última vez (ventas por mes). «esporádico» = vendió en 4 meses o menos del último año · clic para ordenar",
      header: () => sortLabel("ultVenta", true, "Últ. venta"),
      cell: ({ r }) => {
        const vm = vmOf(r), dd = diasSinVender(vm), q = quiebreMesAnterior(vm);
        return (
          <div className="flex flex-col items-end gap-0.5 text-[11px] whitespace-nowrap" title={detalleVm(vm)}>
            {vm ? <span className={dd != null && dd > 90 ? "text-warning" : "text-muted-foreground"}>{textoUltimaVenta(vm)}</span> : "—"}
            {(esEsporadico(vm) || q) && (
              <span className="flex items-center justify-end gap-1">
                {esEsporadico(vm) && <span className="rounded bg-warning/15 text-warning px-1 text-[9px]" title={`Venta esporádica: vendió en solo ${vm.mesesConVenta12m} de los últimos 12 meses`}>esporádico</span>}
                {q && (
                  <span className="rounded bg-destructive/15 text-destructive px-1 text-[9px] cursor-help"
                    title={q.diasAgotado >= q.diasMes - 1
                      ? "Estuvo agotado todo el mes pasado: no pudo vender, por eso no hay ventas que promediar."
                      : `Estuvo agotado ~${q.diasAgotado} días el mes pasado. Cuando tuvo stock vendió ${q.promedioReal != null ? q.promedioReal.toFixed(1) : "—"} por día; el «Prom. real» sale más bajo por esos días sin stock.`}>
                    {q.diasAgotado >= q.diasMes - 1 ? "agotado todo el mes" : `agotado ${q.diasAgotado} d`}
                  </span>
                )}
              </span>
            )}
          </div>
        );
      } },
    { id: "tend", label: "Tend.", align: "right", title: "Tendencia: ritmo diario de este mes frente al del mes anterior (▲ sube, ▼ baja, ▬ estable). Vacío al inicio del mes · clic para ordenar",
      header: () => sortLabel("tend", true, "Tend."),
      cell: ({ r }) => { const t = tendencia(vmOf(r)); return <span className={`text-[11px] whitespace-nowrap ${t ? TENDENCIA_CLASE[t.dir] : "text-muted-foreground"}`}>{t ? `${TENDENCIA_ICONO[t.dir]} ${t.pct > 0 ? "+" : ""}${t.pct}%` : "—"}</span>; } },
    ...SELECTABLE_INDICES.map(idx => ({
      id: `idx:${idx.key}`, label: idx.short, only: selectedKeys.includes(idx.key), align: "right", hdrCls: "text-primary", title: idx.label,
      header: () => idx.short,
      cell: ({ r }) => <span className="font-mono text-primary text-[11px]">{idxFmt(r.salesData?.[idx.key] ?? null)}</span>,
    })),
    { id: "sMin", label: "S.Mín", align: "right", title: `Stock Mínimo (${diasMin} días)`, header: () => "S.Mín", cell: ({ r }) => <span className="text-muted-foreground">{r.stockMin || "—"}</span> },
    { id: "sMax", label: "S.Máx", align: "right", title: `Stock Máximo (${diasMax} días)`, header: () => "S.Máx", cell: ({ r }) => <span className="text-muted-foreground">{r.stockMax || "—"}</span> },
    { id: "sugerido", label: "Prop. Pedido", align: "right", hdrCls: "text-info", title: "Cantidad sugerida por la fórmula · clic para ordenar",
      header: () => sortLabel("sugerido", true, "Prop. Pedido"),
      cell: ({ r }) => <span className={`inline-block px-2 py-0.5 rounded text-[11px] ${getSuggestedStyle(r.suggestedQty)}`}>{r.suggestedQty}</span> },
  ];
  const COLS_BY_ID = Object.fromEntries(ALL_COLS.map(c => [c.id, c]));
  const colsAvailable = ALL_COLS.filter(c => !c.fixed && c.only !== false);
  const orderNow = [...colOrder.filter(id => COLS_BY_ID[id] && COLS_BY_ID[id].only !== false && !COLS_BY_ID[id].fixed),
    ...colsAvailable.map(c => c.id).filter(id => !colOrder.includes(id))];
  const visibleCols = [COLS_BY_ID.sel, ...orderNow.filter(id => !colHidden.has(id)).map(id => COLS_BY_ID[id])];

  // Columnas fijas: la casilla de marcar y las 3 primeras columnas del orden que tenga el usuario (sean las que sean)
  const PIN_COUNT = 3;
  const pinnedList = fijar ? visibleCols.slice(0, PIN_COUNT + 1) : [];   // visibleCols[0] es la casilla de marcar
  const pinned = new Set(pinnedList.map(c => c.id));
  const pinLeft = {}; { let acc = 0; for (const c of pinnedList) { pinLeft[c.id] = acc; acc += c.w ?? 100; } }
  const pinStyle = (id) => {
    const c = COLS_BY_ID[id];
    const w = c?.w ?? 100;   // las fijas necesitan ancho conocido para que las siguientes se peguen justo a su lado
    return pinned.has(id) ? { position: "sticky", left: pinLeft[id], zIndex: 15, minWidth: w, width: w } : (c?.w ? { minWidth: c.w } : undefined);
  };
  const subtotalIdx = visibleCols.findIndex(c => c.id === "subtotal");
  const subtotalRows = includedRows.reduce((s, r) => s + (decisions[r.matchId]?.finalQty || 0) * r.unitCost, 0);
  const subtotalNew  = includedNewItems.reduce((s, i) => s + (newDecisions[i.id]?.finalQty || 0) * (i.offered_cost || 0), 0);

  // «Cantidad para todos» en los productos Nuevos (a los que ves y están marcados)
  const [bulkQty, setBulkQty] = useState("");
  const aplicarBulk = () => {
    const n = parseInt(bulkQty);
    if (!(n >= 0)) return;
    setNewDecisions(prev => {
      const next = { ...prev };
      visibleNewItems.forEach(i => { if (next[i.id]?.included) next[i.id] = { ...next[i.id], finalQty: n }; });
      return next;
    });
  };

  if (rows.length === 0 && newItems.length === 0) {
    return (
      <div className="py-10 text-center text-muted-foreground text-sm space-y-2">
        <Info size={24} className="mx-auto opacity-40" />
        <p>No hay productos asociados ni marcados como nuevos todavía.</p>
        <p className="text-xs">Ve a la pestaña <strong>Asociación</strong> y confirma los productos, o márcalos como <strong>Nuevo</strong> en la pestaña Ítems.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">

      {/* Popup foto fijo — escapa del overflow-x del contenedor de tabla */}
      {photoPreview && (
        <div
          className="fixed z-[9999] pointer-events-none"
          style={{ left: photoPreview.x, top: photoPreview.y }}
        >
          <div className="bg-white rounded-xl shadow-2xl border border-border p-1.5">
            <img src={photoPreview.url} alt={photoPreview.name} className="h-40 w-40 object-contain rounded-lg" />
          </div>
        </div>
      )}

      {restoredAt && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
          <Info size={13} className="flex-shrink-0 text-primary" />
          <span>Recuperé tu borrador de este catálogo (guardado {new Date(restoredAt).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}): cantidades, marcados y cobertura.</span>
          <button type="button" onClick={discardDraft} className="ml-auto text-primary hover:underline">Descartar borrador</button>
          <button type="button" onClick={() => setRestoredAt(null)} className="text-muted-foreground hover:text-foreground" aria-label="Cerrar aviso"><X size={12} /></button>
        </div>
      )}

      {/* Banner de carga de índices */}
      {loadingSales && (
        <div className="flex items-center gap-2 text-xs bg-primary/5 border border-primary/15 rounded-lg px-3 py-2 text-muted-foreground">
          <Loader2 size={13} className="animate-spin text-primary flex-shrink-0" />
          <span>Cargando índices de ventas — los valores de propuesta se actualizarán al terminar...</span>
        </div>
      )}

      {/* Panel compacto: cobertura + pedido · filtros · marcar */}
      <div className="rounded-lg border border-border bg-card divide-y divide-border">
        {/* Cobertura y resumen del pedido */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-3 py-2">
          <div className="flex items-center gap-2" title="«Sugerido» lo calcula la fórmula con estos días de cobertura; «Cant. Final» es tu decisión.">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Cobertura</span>
            <div className="flex items-center gap-1 bg-muted/40 rounded-md px-2 py-0.5 border">
              <span className="text-[11px] text-muted-foreground">Mín</span>
              <Select value={String(diasMin)} onValueChange={(v) => setDiasMin(Number(v))}>
                <SelectTrigger className="h-6 w-[66px] text-xs border-0 bg-transparent p-0 focus:ring-0"><SelectValue /></SelectTrigger>
                <SelectContent>{DIAS_MIN_OPTIONS.map((d) => <SelectItem key={d} value={String(d)}>{d} días</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1 bg-muted/40 rounded-md px-2 py-0.5 border">
              <span className="text-[11px] text-muted-foreground">Máx</span>
              <Select value={String(diasMax)} onValueChange={(v) => setDiasMax(Number(v))}>
                <SelectTrigger className="h-6 w-[66px] text-xs border-0 bg-transparent p-0 focus:ring-0"><SelectValue /></SelectTrigger>
                <SelectContent>{DIAS_MAX_OPTIONS.map((d) => <SelectItem key={d} value={String(d)}>{d} días</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Sparkles size={12} className="text-primary" />
          </div>

          <div className="hidden md:block w-px h-6 bg-border" />

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Tu pedido</span>
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs"><strong className="text-primary text-sm">{includedRows.length + includedNewItems.length}</strong> <span className="text-muted-foreground">marcados</span></span>
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground" title="Desglose del pedido">
              <strong className="text-foreground">{includedRows.length}</strong> reabastecimiento ({offer.default_currency || "USD"} {subtotalRows.toFixed(2)})
              {" + "}<strong className="text-foreground">{includedNewItems.length}</strong> nuevos ({offer.default_currency || "USD"} {subtotalNew.toFixed(2)})
            </span>
            <span className="rounded-md bg-success/10 border border-success/25 px-2 py-0.5 text-sm font-bold text-success ">{offer.default_currency || "USD"} {totalAmount.toFixed(2)}</span>
            {offer.exchange_rate && offer.exchange_rate !== 1 && (
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold" title={`Tasa de cambio ${offer.exchange_rate}`}>{(totalAmount * offer.exchange_rate).toFixed(2)} CUP</span>
            )}
          </div>

          <button onClick={() => setShowHelp(true)} className="ml-auto text-[11px] text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors">
            <HelpCircle size={12} /> ¿Qué significan los índices?
          </button>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mr-1">Filtrar</span>
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nombre, código o ID…" className="h-7 w-48 pl-7 text-xs" />
          </div>
          {rows.length > 0 && <>
            <MultiFilterPopover label="Estado" options={opcionesEstado} value={fEstado} onChange={setFEstado} emptyText="Sin estados" width="w-56" />
            {opcionesAlmacen.length > 1 && <MultiFilterPopover label="Almacén" options={opcionesAlmacen} value={fAlmacen} onChange={setFAlmacen} placeholder="Buscar almacén…" emptyText="Sin almacenes" width="w-72" />}
            {opcionesCat.length > 0 && <MultiFilterPopover label="Categoría de venta" options={opcionesCat} value={fCat} onChange={setFCat} emptyText="Sin categorías" width="w-48" />}
            <Select value={stockMode} onValueChange={setStockMode}>
              <SelectTrigger className="h-7 w-[158px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Existencia: todas</SelectItem>
                <SelectItem value="con">Existencia: con stock</SelectItem>
                <SelectItem value="sin">Existencia: sin stock</SelectItem>
              </SelectContent>
            </Select>
          </>}
          <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none rounded-md border border-border px-2 h-7">
            <input type="checkbox" className="rounded" checked={soloSel} onChange={(e) => setSoloSel(e.target.checked)} />
            Solo marcados
          </label>
          <ColumnChooser columns={colsAvailable} sections={{}} order={orderNow} hidden={colHidden} defaultOrder={DEFAULT_ORDER.filter(id => colsAvailable.some(c => c.id === id))} onChange={changeLayout} />
          <Button type="button" variant={fijar ? "default" : "outline"} size="sm" className="h-7 gap-1 px-2 text-xs" onClick={toggleFijar}
            title="Deja fijas a la izquierda las 3 primeras columnas (según el orden que elegiste en «Columnas») al desplazarte hacia los lados">
            {fijar ? <PinOff size={12} /> : <Pin size={12} />}{fijar ? "Soltar columnas" : "Fijar columnas"}
          </Button>
          <div className="ml-auto flex items-center gap-3 text-xs">
            <span className="text-muted-foreground">Mostrando <strong className="text-foreground">{visibleRows.length + visibleNewItems.length}</strong> de {rows.length + newItems.length}</span>
            {hayFiltros && <button type="button" onClick={limpiarFiltros} className="inline-flex items-center gap-1 text-primary hover:underline"><X size={12} /> Quitar filtros</button>}
          </div>
        </div>

        {/* Marcar para el pedido */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-3 py-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Marcar</span>
          {hayFiltros && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">los {visibleRows.length + visibleNewItems.length} que ves</span>
              <Button type="button" size="sm" variant="outline" className="h-6 text-[11px] px-2" onClick={() => setIncluded(visibleRows, visibleNewItems, true)}>Marcar</Button>
              <Button type="button" size="sm" variant="outline" className="h-6 text-[11px] px-2" onClick={() => setIncluded(visibleRows, visibleNewItems, false)}>Desmarcar</Button>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">todos ({totalFilas})</span>
            <Button type="button" size="sm" variant="outline" className="h-6 text-[11px] px-2" onClick={() => setIncluded(rows, newItems, true)}>Marcar</Button>
            <Button type="button" size="sm" variant="outline" className="h-6 text-[11px] px-2" onClick={() => setIncluded(rows, newItems, false)}>Desmarcar</Button>
          </div>
          <span className="ml-auto text-xs text-muted-foreground"><strong className="text-foreground">{marcados}</strong> marcados de {totalFilas}</span>
        </div>
      </div>

      {/* Tabla */}
      {rows.length > 0 && visibleRows.length === 0 && (
        <p className="text-xs text-muted-foreground text-center py-6 border border-dashed rounded-lg">Ningún producto asociado cumple estos filtros.</p>
      )}
      {visibleRows.length > 0 && (
      <div className="overflow-auto rounded-lg border border-border" style={{ maxHeight: "calc(100vh - 340px)" }}>
        <table className="w-full text-xs" style={{ minWidth: "900px" }}>
          <thead>
            <tr className="bg-muted/50 border-b border-border sticky top-0 z-20">
              {visibleCols.map((c) => (
                <th key={c.id} title={c.title} style={pinStyle(c.id)}
                  className={`px-2 py-2.5 font-medium bg-muted ${c.align === "center" ? "text-center" : c.align === "right" ? "text-right" : "text-left"} ${c.hdrCls ?? "text-muted-foreground"} ${c.nowrap === false ? "" : "whitespace-nowrap"}`}>
                  {c.header()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((r) => {
              const d = decisions[r.matchId] || { finalQty: Math.max(0, r.suggestedQty), included: true };
              const x = {
                r, d,
                warnings:   getWarnings(d.finalQty || 0, r.minQty, r.packMultiple),
                isOverride: (d.finalQty || 0) !== Math.max(0, r.suggestedQty),
                subtotal:   (d.finalQty || 0) * r.unitCost,
              };
              return (
                <tr
                  key={r.matchId}
                  title="Clic para ver la ficha del producto"
                  onClick={(e) => { if (e.target.closest("input,button,select,textarea,a,label,[role=combobox]")) return; openDetail(r); }}
                  className={`group border-b border-border/50 last:border-0 transition-opacity cursor-pointer hover:bg-muted/30 ${!d.included ? "opacity-40" : ""}`}
                >
                  {visibleCols.map((c) => (
                    <td key={c.id} style={pinStyle(c.id)}
                      className={`px-2 py-2 ${c.align === "center" ? "text-center" : c.align === "right" ? "text-right" : ""} ${c.cellCls ?? ""} ${pinned.has(c.id) ? "bg-background group-hover:bg-muted" : ""}`}>
                      {c.cell(x)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {includedRows.length > 0 && subtotalIdx >= 0 && (
            <tfoot className="sticky bottom-0 z-20">
              <tr className="border-t border-border bg-muted">
                <td colSpan={subtotalIdx} className="px-2 py-2 text-right text-xs font-semibold text-muted-foreground">
                  Subtotal reabastecimiento ({includedRows.length}):
                </td>
                <td className="px-2 py-2 text-right text-xs font-bold whitespace-nowrap">{offer.default_currency || "USD"} {subtotalRows.toFixed(2)}</td>
                {visibleCols.length - subtotalIdx - 1 > 0 && <td colSpan={visibleCols.length - subtotalIdx - 1} />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      )}

      {/* ── Bloque Productos Nuevos ── */}
      {visibleNewItems.length > 0 && (
        <div className="rounded-lg border border-warning/40 overflow-hidden">
          <div className="bg-warning/10 px-4 py-2.5 flex items-center gap-2 border-b border-warning/25 ">
            <Star size={13} className="text-warning fill-warning/60" />
            <span className="text-xs font-semibold text-warning ">
              Productos Nuevos — sin asociación interna
            </span>
            <span className="text-[10px] text-warning ml-1">
              · Cantidad a criterio del comercial · Sin stock ni índices
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-[11px] text-warning ">Cantidad para todos los marcados</span>
              <Input type="number" min={0} value={bulkQty} onChange={e => setBulkQty(e.target.value)} onKeyDown={e => { if (e.key === "Enter") aplicarBulk(); }}
                className="h-7 w-16 text-center text-xs border-warning/40" placeholder="3" />
              <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs border-warning/40" disabled={bulkQty === ""} onClick={aplicarBulk}>Aplicar</Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-warning/10 border-b border-warning/25 ">
                  <th className="px-3 py-2 w-7">
                    <input
                      type="checkbox"
                      className="rounded"
                      checked={visibleNewItems.length > 0 && visibleNewItems.every(i => newDecisions[i.id]?.included)}
                      onChange={e => {
                        const val = e.target.checked;
                        setNewDecisions(prev => {
                          const next = { ...prev };
                          visibleNewItems.forEach(i => { next[i.id] = { ...next[i.id], included: val }; });
                          return next;
                        });
                      }}
                    />
                  </th>
                  <th className="px-3 py-2 text-left font-medium text-muted-foreground">Cód. Proveedor</th>
                  <th className="px-3 py-2 text-left font-medium text-muted-foreground min-w-[200px]">Nombre del Producto</th>
                  <th className="px-3 py-2 text-right font-medium text-muted-foreground">Precio Unit.</th>
                  <th className="px-3 py-2 text-right font-medium text-muted-foreground">Mín.</th>
                  <th className="px-3 py-2 text-right font-medium text-muted-foreground">Múlt.</th>
                  <th className="px-3 py-2 text-center font-medium text-primary">Cant. Final ✍</th>
                  <th className="px-3 py-2 text-right font-medium text-muted-foreground">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {visibleNewItems.map((item) => {
                  const d = newDecisions[item.id] || { finalQty: item.min_qty || 1, included: true };
                  const warnings = getWarnings(d.finalQty || 0, item.min_qty || 1, item.pack_multiple || 1);
                  const subtotal = (d.finalQty || 0) * (item.offered_cost || 0);
                  const currency = item.currency || offer.default_currency || "USD";
                  return (
                    <tr key={item.id} className={`border-b border-warning/25  last:border-0 transition-opacity ${!d.included ? "opacity-40" : ""}`}>
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={!!d.included}
                          onChange={e => setNewDecisions(prev => ({ ...prev, [item.id]: { ...prev[item.id], included: e.target.checked } }))}
                          className="rounded"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-mono text-muted-foreground whitespace-nowrap">
                        {item.supplier_product_code || "—"}
                      </td>
                      <td className="px-3 py-2.5 font-medium max-w-[300px]">
                        <span className="block text-wrap break-words">{item.supplier_product_name || "—"}</span>
                        {item.discontinued && <span className="text-[10px] font-semibold text-destructive">Descontinuado por el proveedor</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {currency} {(item.offered_cost || 0).toFixed(2)}<PriceMove itemId={item.id} />
                      </td>
                      <td className="px-3 py-2.5 text-right text-muted-foreground">{item.min_qty || 1}</td>
                      <td className="px-3 py-2.5 text-right text-muted-foreground">{item.pack_multiple || 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-col items-center gap-0.5">
                          <Input
                            type="number" min={0}
                            value={d.finalQty ?? ""}
                            onChange={e => setNewDecisions(prev => ({ ...prev, [item.id]: { ...prev[item.id], finalQty: parseInt(e.target.value) || 0 } }))}
                            disabled={!d.included}
                            className={`h-7 w-20 text-center text-xs ${warnings.length ? "border-warning/60" : "border-warning/40 focus:border-warning"}`}
                          />
                          {warnings.map((w, i) => (
                            <span key={i} className="text-warning text-[10px]">{w}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                        {currency} {subtotal.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {includedNewItems.length > 0 && (
                <tfoot>
                  <tr className="border-t border-warning/25 bg-warning/10 ">
                    <td colSpan={7} className="px-3 py-2 text-right text-xs font-semibold text-warning ">
                      Subtotal Productos Nuevos:
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-xs text-warning ">
                      {offer.default_currency || "USD"} {includedNewItems.reduce((s, i) => s + (newDecisions[i.id]?.finalQty || 0) * (i.offered_cost || 0), 0).toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {!isAuditor && (
      <div className="sticky bottom-0 bg-background/95 backdrop-blur-sm pt-2 pb-1 border-t border-border -mx-1 px-1">
        <Button onClick={handleCreate} disabled={creating || (includedRows.length === 0 && includedNewItems.length === 0)} className="w-full">
          <ShoppingCart size={15} className="mr-2" />
          {creating
            ? "Generando pedido..."
            : `Generar Pedido — ${includedRows.length + includedNewItems.length} productos · ${offer.default_currency || "USD"} ${totalAmount.toFixed(2)}`
          }
        </Button>
      </div>
      )}

      <IndicesHelpModal open={showHelp} onClose={() => setShowHelp(false)} />
      <ProductDetailSheet product={detailProduct} onClose={() => setDetailProduct(null)} />
    </div>
  );
}
