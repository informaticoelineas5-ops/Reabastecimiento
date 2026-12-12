import React, { useState, useMemo } from "react";
import { useParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertTriangle, CheckCircle2, Package, Truck, FileDown, FileSpreadsheet, Edit3, Trash2, FileText, RefreshCw, Send, ChevronDown, ChevronUp, BarChart3, ArrowLeft, Ban } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { generatePurchaseOrderPDF } from "@/components/procurement/PurchaseOrderPDF";
import { generatePurchaseOrderExcel } from "@/components/procurement/PurchaseOrderExcel";
import EditOrderDialog from "@/components/procurement/EditOrderDialog";
import OrderStageStepper from "@/components/procurement/OrderStageStepper";
import OrderAnalysisPanel from "@/components/procurement/OrderAnalysisPanel";
import PdfSectionsDialog from "@/components/procurement/PdfSectionsDialog";
import OrderQuotesPanel from "@/components/quotes/OrderQuotesPanel";
import NewQuoteDialog from "@/components/quotes/NewQuoteDialog";
import { listQuotes, getQuote } from "@/api/quotesClient";
import { splitNotes } from "@/lib/orderMeta";
import { runThrottled } from "@/utils/throttledWrites";
import { ORDER_STATUS_CONFIG, orderStatusKey, orderFlowLabel, orderReviewOn } from "@/utils/orderFlow";
import { finalizePurchaseOrder } from "@/api/reabApiClient";
import { procurementRole } from "@/utils/quoteFlow";
import { useOrderReview } from "@/hooks/useOrderReview";
import { transitionReview, closeReview, effectiveQty, EDITING_ROLE } from "@/lib/orderReviewStore";
import OrderReviewBar from "@/components/procurement/OrderReviewBar";
import OrderReviewCell from "@/components/procurement/OrderReviewCell";
import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import WhoElseHasIt from "@/components/procurement/WhoElseHasIt";

// Detalle del PEDIDO tras el rediseño de compras (nov‑2026): el pedido solo se arma, se envía y espera la Oferta del
// proveedor (Borrador → Enviado al proveedor → Ofertado). La revisión de IC y M/E es de la Oferta; el pago y el tránsito,
// de la Operación. La antigua «Confirmación del proveedor» (aceptar/rechazar ítems) desaparece: ahora es la Oferta.
const STATUS_CONFIG = ORDER_STATUS_CONFIG;

export default function PurchaseOrderDetail() {
  const { id } = useParams();
  const { isAdmin, isComercial, isAnalista, isRevisor, isAuditor, user } = useProcurementUser();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [showEdit, setShowEdit]         = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting]         = useState(false);
  const [qtyEdits]                      = useState({});   // (la edición de cantidades se hace en «Editar»)
  const [transitioning, setTransitioning] = useState(false);
  const [showSupplierView, setShowSupplierView] = useState(false);
  // Descarga para el proveedor: null = cerrado; "pdf" | "excel" = formato elegido (si hay varios productos, antes se marcan los de catálogos anteriores)
  const [showPdfDialog, setShowPdfDialog] = useState(null);
  const download = (fmt, previousKeys) => (fmt === "excel" ? generatePurchaseOrderExcel(order, items, { previousKeys }) : generatePurchaseOrderPDF(order, items, {}, { previousKeys }));
  const startDownload = (fmt) => (supplierGroups.length > 1 ? setShowPdfDialog(fmt) : download(fmt));
  const [registering, setRegistering]   = useState(false);
  const [cancelOpen, setCancelOpen]     = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const { review, demoOn } = useOrderReview(id);
  const role = procurementRole({ isAdmin, isComercial, isAnalista, isRevisor });

  const { data: order, isLoading: loadingOrder } = useQuery({
    queryKey: ["purchase-order", id],
    queryFn: () => base44.entities.PurchaseOrder.filter({ id }),
    select: d => d[0],
  });

  const { data: items = [], isLoading: loadingItems } = useQuery({
    queryKey: ["purchase-order-items", id],
    queryFn: () => base44.entities.PurchaseOrderItem.filter({ purchase_order_id: id }, "product_name", 200),
    enabled: !!id,
  });

  // Ofertas del proveedor para este pedido
  const { data: quotesData, isLoading: loadingQuotes } = useQuery({
    queryKey: ["supplier-quotes", "by-order", id],
    // La lista no trae las líneas: se pide el detalle de cada oferta (un pedido tiene pocas) para contar sus líneas
    queryFn: async () => {
      const r = await listQuotes({ purchase_order_id: id });
      const rows = await Promise.all(r.rows.map(q => getQuote(q.id).then(d => ({ ...q, ...d.data, items_count: d.data.items?.length ?? 0 })).catch(() => q)));
      return { ...r, rows };
    },
    enabled: !!id,
  });
  const quotes = quotesData?.rows ?? [];

  // ── Supplier-grouped view (for multi-match / pack items) ─────
  // Must be before early returns to comply with Rules of Hooks
  const supplierGroups = useMemo(() => {
    const groups = new Map();
    items.forEach(item => {
      if (item.status === "excluded") return;   // las líneas excluidas no van al proveedor
      const key = item.offer_item_id || item.id;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          supplier_product_code: item.supplier_product_code,
          supplier_product_name: item.supplier_product_name,
          unit_cost: item.unit_cost || 0,
          currency: item.currency || order?.currency,
          items: [],
        });
      }
      groups.get(key).items.push(item);
    });
    return [...groups.values()];
  }, [items, order]);
  const hasPackItems = supplierGroups.some(g => g.items.length > 1);

  if (loadingOrder || loadingItems) return <div className="p-6 space-y-3"><Skeleton className="h-8 w-64" /><Skeleton className="h-[400px] w-full" /></div>;
  if (!order) return <div className="p-6 text-muted-foreground">Pedido no encontrado.</div>;

  // Revisión IC → M/E (reunión 10-dic): la cantidad que vale es la del último rol que la puso
  const reviewOn  = orderReviewOn(order);
  const qtyOf     = (i) => (review ? effectiveQty(i, review) : (i.final_qty || 0));
  const subOf     = (i) => (i.status === "excluded" ? 0 : review ? qtyOf(i) * (i.unit_cost || 0) : (i.subtotal || 0));
  const totalAmount     = items.reduce((s, i) => s + subOf(i), 0);
  const manualOverrides = items.filter(i => i.suggested_qty !== i.final_qty);
  const hasQtyEdits     = false;

  // ── Permisos ─────────────────────────────────────────────────
  const st          = orderStatusKey(order, { hasQuote: quotes.length > 0 });
  const isOwner     = !!user && order.created_by === user.email;
  const canManage   = !isAuditor && (isAdmin || isComercial);
  const canEditQty  = canManage && st === "borrador";
  const canSend     = canManage && st === (reviewOn ? "aprobado" : "borrador");
  const approvedQuote = quotes.find(q => q.status === "aprobado");
  const canCancel   = canManage && (isAdmin || isOwner) && st !== "cancelado" && !approvedQuote;
  const canDelete   = isAdmin || (isOwner && st === "borrador");
  const canRegisterQuote = canManage && ["enviado_proveedor", "ofertado"].includes(st);
  const canDownload = true;   // el pedido ya no espera aprobación: cualquiera que lo ve puede descargarlo

  const errText = (err) => friendlyError(err);

  // ── Acciones ─────────────────────────────────────────────────
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["purchase-order", id] });
    queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
  };
  // Cambio de estado: POST /transition (lo resuelve el cliente de la API). Cancelar exige motivo.
  const updateStatus = async (status, extra = {}) => {
    await base44.entities.PurchaseOrder.update(order.id, { status, ...extra });
    invalidate();
  };

  const handleSend = async () => {
    setTransitioning(true);
    try {
      await updateStatus("enviado_proveedor");
      if (review) closeReview(order.id, { user });
      toast({ title: "Pedido marcado como enviado", description: "Cuando el proveedor responda, registra su oferta en este pedido." });
    } catch (err) {
      toast({ title: "No se pudo marcar como enviado", description: errText(err), variant: "destructive" });
    } finally { setTransitioning(false); }
  };

  // Revisión: enviar a IC, aprobar o rechazar. Al aprobar M/E se escribe en el servidor la cantidad final de cada línea.
  const handleReview = async (t, reason) => {
    setTransitioning(true);
    try {
      if (t.to === "aprobado") {
        const changed = items.filter(i => i.status !== "excluded" && effectiveQty(i, review) !== (i.final_qty || 0));
        if (changed.length) {
          await runThrottled(changed.map(i => () => base44.entities.PurchaseOrderItem.update(i.id, { final_qty: effectiveQty(i, review) })));
          await finalizePurchaseOrder(order.id);
          queryClient.invalidateQueries({ queryKey: ["purchase-order-items", id] });
        }
      }
      transitionReview(order, t.to, { reason, user, role, items });
      invalidate();
      toast({
        title: t.to === "revision_ic" ? "Pedido enviado a revisión de IC" : t.to === "revision_me" ? "Aprobado por IC: pasa a M/E"
          : t.to === "aprobado" ? "Pedido aprobado" : "Pedido rechazado",
        description: t.to === "aprobado" ? "Vuelve al comercial con la cantidad final; ya solo se puede enviar al proveedor."
          : t.to === "borrador" ? "Vuelve al comercial en Borrador con el motivo." : undefined,
      });
    } catch (err) {
      toast({ title: "No se pudo cambiar el estado del pedido", description: errText(err), variant: "destructive" });
    } finally { setTransitioning(false); }
  };

  const handleCancel = async () => {
    setTransitioning(true);
    try {
      await updateStatus("cancelado", { reason: cancelReason.trim() });
      setCancelOpen(false); setCancelReason("");
      toast({ title: "Pedido cancelado" });
    } catch (err) {
      toast({ title: "No se pudo cancelar el pedido", description: errText(err), variant: "destructive" });
    } finally { setTransitioning(false); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      if (items?.length) await runThrottled(items.map(it => () => base44.entities.PurchaseOrderItem.delete(it.id)));
      await base44.entities.PurchaseOrder.delete(order.id);
      if (order.offer_id) {
        await base44.entities.SupplierOffer.update(order.offer_id, { status: "fully_matched" });
        queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });
      }
      queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      toast({ title: "Pedido eliminado", description: `Pedido #${order.id.slice(-6).toUpperCase()} eliminado.` });
      navigate("/procurement/PurchaseOrders");
    } catch (err) {
      toast({ title: "No se pudo eliminar el pedido", description: errText(err), variant: "destructive" });
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1200px] xl:max-w-[1500px] 2xl:max-w-[1900px] min-[2400px]:max-w-[2400px] mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <Link to="/procurement/PurchaseOrders" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-2">
            <ArrowLeft size={13} /> Volver a Pedidos
          </Link>
          <h1 className="text-xl font-bold">Pedido #{order.id.slice(-6).toUpperCase()}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="text-sm text-muted-foreground flex items-center gap-1"><Truck size={13} /> {order.supplier_name}</span>
            <Badge className={`text-[10px] border ${STATUS_CONFIG[st]?.className || "bg-muted/60 text-foreground border-border"}`}>
              {orderFlowLabel(order, { hasQuote: quotes.length > 0 })}
            </Badge>
            <Badge variant="outline" className="text-xs">{order.currency || "USD"}{order.exchange_rate && order.exchange_rate !== 1 ? ` · TC: ${order.exchange_rate}` : ""}</Badge>
          </div>
        </div>

        <div className="flex gap-2 items-start flex-wrap">
          {canSend && (
            <Button size="sm" disabled={transitioning} onClick={handleSend}>
              {transitioning ? <RefreshCw size={13} className="mr-1.5 animate-spin" /> : <Send size={13} className="mr-1.5" />} {reviewOn ? "Enviar al proveedor" : "Marcar como enviado al proveedor"}
            </Button>
          )}

          {canEditQty && (
            <Button size="sm" variant="outline" onClick={() => setShowEdit(true)}>
              <Edit3 size={13} className="mr-1.5" /> Editar
            </Button>
          )}

          {canDownload && (
            <>
              <Button size="sm" variant="outline" onClick={() => startDownload("pdf")}>
                <FileDown size={13} className="mr-1.5" /> Descargar Pedido PDF
              </Button>
              <Button size="sm" variant="outline" onClick={() => startDownload("excel")}>
                <FileSpreadsheet size={13} className="mr-1.5" /> Descargar Pedido Excel
              </Button>
            </>
          )}

          {canCancel && (
            <Button size="sm" variant="outline" disabled={transitioning} onClick={() => { setCancelReason(""); setCancelOpen(true); }}>
              <Ban size={13} className="mr-1.5" /> Cancelar pedido
            </Button>
          )}

          {canDelete && (
            <>
              <div className="w-px h-8 bg-border self-center" />
              {confirmDelete ? (
                <div className="flex items-center gap-1.5 bg-destructive/5 border border-destructive/20 rounded-md px-2 py-1">
                  <span className="text-xs text-destructive font-medium">¿Eliminar pedido?</span>
                  <Button size="sm" variant="destructive" disabled={deleting} onClick={handleDelete} className="h-7 px-3 text-xs">
                    {deleting ? "Eliminando..." : "Confirmar"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)} className="h-7 px-2 text-xs">Cancelar</Button>
                </div>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setConfirmDelete(true)} className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 size={13} className="mr-1.5" /> Eliminar
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Pasos del pedido ── */}
      <OrderStageStepper order={order} hasQuote={quotes.length > 0} />

      {st !== "cancelado" && !["enviado_proveedor", "ofertado"].includes(st) && (
        <OrderReviewBar status={st} role={role} review={review} demoOn={demoOn} isAdmin={isAdmin} busy={transitioning} onTransition={handleReview} />
      )}

      {st === "cancelado" && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/30 text-xs text-destructive">
          <Ban size={14} /> Pedido cancelado{order.cancel_reason || order.reason ? `: ${order.cancel_reason || order.reason}` : "."}
        </div>
      )}
      {st === "enviado_proveedor" && canManage && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-info/10 border border-info/30 text-xs text-foreground">
          <Truck size={14} className="text-info" />
          Pedido enviado al proveedor. Cuando responda, registra su <strong className="mx-1">oferta</strong> aquí abajo: se compara con el pedido y pasa a revisión de IC y M/E.
        </div>
      )}
      {approvedQuote && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-success/10 border border-success/30 text-xs text-foreground">
          <CheckCircle2 size={14} className="text-success" />
          La oferta <strong className="mx-1">{approvedQuote.code}</strong> fue aprobada: el seguimiento (pagos, tránsito, recepción) sigue en su operación.
          {approvedQuote.operation_id && <Link className="ml-1 font-medium text-primary hover:underline" to={`/procurement/OperationDetail/${approvedQuote.operation_id}`}>Abrir operación →</Link>}
        </div>
      )}

      {/* Meta */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3 text-center">
          <p className="text-xl font-bold text-primary">{items.length}</p>
          <p className="text-xs text-muted-foreground">Productos</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-xl font-bold text-success">{order.currency || "USD"} {totalAmount.toFixed(2)}</p>
          <p className="text-xs text-muted-foreground">Total</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-xl font-bold text-warning">{manualOverrides.length}</p>
          <p className="text-xs text-muted-foreground">Ajustes manuales</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-sm font-bold">{order.created_at ? format(new Date(order.created_at), "dd MMM yyyy", { locale: es }) : "—"}</p>
          <p className="text-xs text-muted-foreground">Creado</p>
          {(isAdmin || isAnalista || isRevisor) && <p className="text-[10px] text-muted-foreground">por {order.created_by}</p>}
        </Card>
      </div>

      {/* Ofertas del proveedor para este pedido */}
      {st !== "borrador" && st !== "cancelado" && (
        <OrderQuotesPanel quotes={quotes} loading={loadingQuotes} canRegister={canRegisterQuote && !approvedQuote} onRegister={() => setRegistering(true)} />
      )}

      {order.offer_id && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Package size={13} />
          Armado desde el catálogo:{" "}
          <Link to={`/procurement/SupplierOfferDetail/${order.offer_id}`} className="text-primary hover:underline font-medium">
            {order.offer_name}
          </Link>
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="lines">
        <TabsList>
          <TabsTrigger value="lines" className="text-xs">
            <FileText size={13} className="mr-1" /> Líneas del Pedido ({items.length})
          </TabsTrigger>
          <TabsTrigger value="analysis" className="text-xs">
            <BarChart3 size={13} className="mr-1" /> Análisis de productos
          </TabsTrigger>
        </TabsList>

        {/* ── Lines Tab ── */}
        <TabsContent value="lines">
          <Card className="p-4">
            {canEditQty && (
              <div className="mb-3 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Edit3 size={13} className="text-primary" />
                  <span>
                    {isAnalista ? "Para cambiar cantidades o excluir líneas, pulsa Editar (arriba). Aquí verás el resultado antes de enviar al Revisor." : "Para cambiar cantidades o excluir líneas, pulsa Editar (arriba). Aquí verás el resultado antes de aprobar."}
                  </span>
                </div>
                {hasQtyEdits && (
                  <Badge variant="outline" className="text-[10px] text-primary border-primary">
                    {Object.keys(qtyEdits).length} cantidad(es) modificada(s) — se guardarán al continuar
                  </Badge>
                )}
              </div>
            )}

            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">
                {hasPackItems ? "Detalle por Producto Interno" : "Líneas del Pedido"}
              </h3>
              <div className="flex items-center gap-2">
                {manualOverrides.length > 0 && (
                  <Badge variant="outline" className="text-xs text-warning border-warning">
                    <AlertTriangle size={10} className="mr-1" /> {manualOverrides.length} ajuste(s) manual(es)
                  </Badge>
                )}
                {hasPackItems && (
                  <button
                    onClick={() => setShowSupplierView(v => !v)}
                    className="flex items-center gap-1 text-[11px] text-info hover:text-info transition-colors"
                  >
                    <Package size={11} />
                    Vista proveedor
                    {showSupplierView ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                  </button>
                )}
              </div>
            </div>

            {/* ── Vista Proveedor (toggle) ── */}
            {hasPackItems && showSupplierView && (
              <div className="mb-4 rounded-lg border border-info/25 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-muted/30 border-b border-border">
                        <th className="px-3 py-2 text-left font-medium text-muted-foreground">Cód. Proveedor</th>
                        <th className="px-3 py-2 text-left font-medium text-muted-foreground">Nombre Proveedor</th>
                        <th className="px-3 py-2 text-right font-medium text-muted-foreground">Cant. Total</th>
                        <th className="px-3 py-2 text-right font-medium text-muted-foreground">Precio Unit.</th>
                        <th className="px-3 py-2 text-right font-medium text-muted-foreground">Subtotal</th>
                        <th className="px-3 py-2 text-left font-medium text-muted-foreground text-[10px]">Productos internos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supplierGroups.map(group => {
                        const totalQty = group.items.reduce((s, i) => {
                          const eq = qtyEdits[i.id];
                          return s + (eq != null ? eq : qtyOf(i));
                        }, 0);
                        const subtotal = totalQty * group.unit_cost;
                        const isMulti  = group.items.length > 1;
                        return (
                          <tr key={group.key} className={`border-b border-border/50 last:border-0 ${isMulti ? "bg-info/10 " : ""}`}>
                            <td className="px-3 py-2.5 font-mono font-semibold text-primary">
                              {group.supplier_product_code || "—"}
                            </td>
                            <td className="px-3 py-2.5 max-w-[200px]">
                              <p className="font-medium truncate">{group.supplier_product_name || "—"}</p>
                              {isMulti && (
                                <span className="text-[10px] bg-info/15 text-info px-1 py-0.5 rounded font-medium">
                                  Pack ×{group.items.length}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-lg">{totalQty}</td>
                            <td className="px-3 py-2.5 text-right">{group.currency} {group.unit_cost.toFixed(2)}</td>
                            <td className="px-3 py-2.5 text-right font-semibold">{group.currency} {subtotal.toFixed(2)}</td>
                            <td className="px-3 py-2.5 text-muted-foreground max-w-[220px]">
                              {group.items.map(i => {
                                const q = qtyEdits[i.id] ?? qtyOf(i);
                                return (
                                  <div key={i.id} className="truncate text-[10px]">
                                    {i.internal_product_codigo || i.internal_product_code} × {q}
                                  </div>
                                );
                              })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-border bg-muted/30">
                        <td colSpan={4} className="px-3 py-2 text-right font-semibold text-sm">Total al proveedor:</td>
                        <td className="px-3 py-2 font-bold text-sm">
                          {order.currency || "USD"} {supplierGroups.reduce((s, g) => {
                            const totalQty = g.items.reduce((ss, i) => ss + (qtyEdits[i.id] ?? qtyOf(i)), 0);
                            return s + totalQty * g.unit_cost;
                          }, 0).toFixed(2)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/50 border-b border-border">
                    {["Cód. Proveedor", "Producto", "Unidad", "U/Caja", "Stock actual", reviewOn ? "Sistema" : "Sugerido", ...(reviewOn ? ["Comercial", "IC", "M/E"] : []), "Cant. Final", "Precio unit.", "Subtotal", ...(reviewOn ? [] : ["Ajuste"])].map(h => (
                      <th key={h} className="px-3 py-2.5 text-left font-medium text-muted-foreground whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map(item => {
                    const isOverride    = item.suggested_qty !== item.final_qty;
                    const editedQty     = qtyEdits[item.id];
                    const displayQty    = editedQty != null ? editedQty : qtyOf(item);
                    const isExcluded    = item.status === "excluded";
                    const displaySub    = isExcluded ? 0 : (editedQty != null ? editedQty * (item.unit_cost || 0) : subOf(item));
                    const rl            = review?.lines?.[item.id] ?? {};
                    const comQty        = st === "borrador" ? item.final_qty : (rl.com?.qty ?? item.final_qty);
                    const editing       = EDITING_ROLE[st];
                    const can           = (r) => !isExcluded && !isAuditor && (role === "admin" || role === r);
                    const packMultiple  = item.pack_multiple ?? 1;
                    const minQty        = item.min_qty ?? 1;
                    const multWarn      = packMultiple > 1 && (displayQty || 0) > 0 && (displayQty || 0) % packMultiple !== 0;
                    const minWarn       = (displayQty || 0) > 0 && (displayQty || 0) < minQty;
                    return (
                      <tr key={item.id} className={`border-b border-border/50 hover:bg-muted/20 ${isExcluded ? "opacity-50" : ""}`}>
                        <td className="px-3 py-2.5 font-mono text-primary font-semibold">
                          {item.supplier_product_code || item.internal_product_code || "—"}
                          {item.supplier_product_code && item.internal_product_code && (
                            <p className="text-[10px] font-mono text-muted-foreground font-normal">{item.internal_product_code}</p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 max-w-[180px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className={`font-medium truncate ${isExcluded ? "line-through" : ""}`}>{item.product_name}</p>
                            {isExcluded && <span className="text-[10px] bg-destructive/15 text-destructive px-1.5 py-0.5 rounded font-semibold shrink-0">EXCLUIDO</span>}
                            {item.is_new_product && (
                              <span className="text-[10px] bg-warning/15 text-warning px-1.5 py-0.5 rounded font-semibold shrink-0">NUEVO</span>
                            )}
                          </div>
                          <WhoElseHasIt code={item.internal_product_code} name={item.product_name} supplierCode={item.supplier_product_code} storeId={item.internal_offer_id} className="-ml-1" />
                          {item.supplier_product_name && item.supplier_product_name !== item.product_name && (
                            <p className="text-[10px] text-muted-foreground truncate">{item.supplier_product_name}</p>
                          )}
                        </td>
                        <td className="px-3 py-2.5">{item.unit || "—"}</td>
                        <td className="px-3 py-2.5 text-muted-foreground">{packMultiple > 1 ? packMultiple : 1}</td>
                        <td className="px-3 py-2.5">{item.current_stock ?? "—"}</td>
                        <td className="px-3 py-2.5 text-info">{item.suggested_qty ?? "—"}</td>
                        {reviewOn && (
                          <>
                            <td className="px-3 py-2.5 align-top">
                              <OrderReviewCell orderId={order.id} itemId={item.id} roleKey="com" qty={comQty} note={rl.com?.note ?? item.override_reason}
                                editNote={editing === "com" && canManage && can("comercial")} />
                            </td>
                            <td className="px-3 py-2.5 align-top">
                              <OrderReviewCell orderId={order.id} itemId={item.id} roleKey="ic" qty={rl.ic?.qty} note={rl.ic?.note}
                                editQty={editing === "ic" && can("analista")} editNote={editing === "ic" && can("analista")} placeholder={comQty} />
                            </td>
                            <td className="px-3 py-2.5 align-top">
                              <OrderReviewCell orderId={order.id} itemId={item.id} roleKey="me" qty={rl.me?.qty} note={rl.me?.note}
                                editQty={editing === "me" && can("revisor")} editNote={editing === "me" && can("revisor")} placeholder={rl.ic?.qty ?? comQty} />
                            </td>
                          </>
                        )}
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            <span className={`font-bold ${isOverride ? "text-primary" : ""}`}>{displayQty}</span>
                            {isOverride && <CheckCircle2 size={11} className="text-primary" />}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">{item.currency || order.currency} {(item.unit_cost || 0).toFixed(2)}</td>
                        <td className="px-3 py-2.5 font-semibold">{item.currency || order.currency} {displaySub.toFixed(2)}</td>
                        {!reviewOn && <td className="px-3 py-2.5 text-muted-foreground italic">{item.override_reason || ""}</td>}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border bg-muted/30">
                    <td colSpan={reviewOn ? 11 : 8} className="px-3 py-2.5 text-right font-semibold text-sm">Total:</td>
                    <td className="px-3 py-2.5 font-bold text-sm">
                      {order.currency || "USD"} {totalAmount.toFixed(2)}
                    </td>
                    {!reviewOn && <td />}
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          {splitNotes(order.notes).text && (
            <Card className="p-4 mt-3">
              <h3 className="text-xs font-semibold text-muted-foreground mb-1">Observaciones</h3>
              <p className="text-sm">{splitNotes(order.notes).text}</p>
            </Card>
          )}
        </TabsContent>

        {/* ── Análisis de índices: lo que vio el comercial al armar el pedido ── */}
        <TabsContent value="analysis">
          <Card className="p-4"><OrderAnalysisPanel order={order} items={items} /></Card>
        </TabsContent>
      </Tabs>

      <EditOrderDialog
        open={showEdit}
        onClose={() => setShowEdit(false)}
        order={order}
        items={items}
      />

      {/* Cancelar con motivo */}
      <Dialog open={cancelOpen} onOpenChange={(o) => { if (!o && !transitioning) setCancelOpen(false); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar pedido</DialogTitle>
            <DialogDescription>Escribe el motivo. El pedido queda visible pero ya no admite ofertas.</DialogDescription>
          </DialogHeader>
          <Textarea autoFocus rows={3} aria-label="Motivo de la cancelación" value={cancelReason} onChange={e => setCancelReason(e.target.value)} placeholder="Motivo…" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" disabled={transitioning} onClick={() => setCancelOpen(false)}>Volver</Button>
            <Button size="sm" variant="destructive" disabled={transitioning || cancelReason.trim().length < 3} onClick={handleCancel}>Cancelar pedido</Button>
          </div>
        </DialogContent>
      </Dialog>

      <NewQuoteDialog open={registering} onClose={() => setRegistering(false)} presetOrder={order}
        onCreated={(qt) => { queryClient.invalidateQueries({ queryKey: ["supplier-quotes"] }); navigate(`/procurement/QuoteDetail/${qt.id}`); }} />

      <PdfSectionsDialog open={!!showPdfDialog} format={showPdfDialog} onClose={() => setShowPdfDialog(null)} orderId={order.id}
        groups={supplierGroups.map(g => ({ key: g.key, supplier_product_code: g.supplier_product_code, supplier_product_name: g.supplier_product_name, qty: g.items.reduce((s, i) => s + (i.final_qty || 0), 0) }))}
        onGenerate={(previousKeys) => download(showPdfDialog, previousKeys)} />
    </div>
  );
}
