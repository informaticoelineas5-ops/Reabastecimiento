import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FilterBar, FilterField, FilterSearch } from "@/components/common/FilterBar";
import { ListFilter } from "lucide-react";
import { ClipboardList, ExternalLink, Truck, Package, DollarSign, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import { runThrottled } from "@/utils/throttledWrites";
import { orderFlowLabel, orderStatusKey, ORDER_STATUS_CONFIG as STATUS_CONFIG } from "@/utils/orderFlow";

export default function PurchaseOrders() {
  const { isLoading: loadingUser, isAdmin: esAdmin, isAuditor, user, getOwnerFilter } = useProcurementUser();
  const isAdmin = esAdmin || isAuditor;   // el auditor ve la lista global, pero canDelete lo deja fuera
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Determina si el usuario puede eliminar un pedido específico
  const canDelete = (order) => {
    if (isAuditor) return false;
    if (esAdmin) return true;
    if (!user) return false;
    return order.created_by === user.email && order.status === "borrador";   // el comercial solo borra en borrador
  };

  const handleDelete = async (order) => {
    setDeleting(true);
    try {
      // Eliminar ítems primero, luego el pedido
      const items = await base44.entities.PurchaseOrderItem.filter({ purchase_order_id: order.id });
      if (items?.length) {
        await runThrottled(items.map(it => () => base44.entities.PurchaseOrderItem.delete(it.id)));
      }
      await base44.entities.PurchaseOrder.delete(order.id);
      if (order.offer_id) {
        await base44.entities.SupplierOffer.update(order.offer_id, { status: "fully_matched" });
        queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });
      }
      queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      toast({ title: "Pedido eliminado", description: `Pedido #${order.id.slice(-6).toUpperCase()} eliminado correctamente.` });
    } catch (err) {
      toast({ title: "No se pudo eliminar el pedido", description: friendlyError(err), variant: "destructive" });
    } finally {
      setDeleting(false);
      setConfirmDeleteId(null);
    }
  };

  const filter = getOwnerFilter();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["purchase-orders", filter],
    queryFn: () => filter ? base44.entities.PurchaseOrder.filter(filter, "-created_date", 200) : base44.entities.PurchaseOrder.list("-created_date", 200),
    enabled: !loadingUser,
  });

  const filtered = orders.filter(o => {
    const q = search.toLowerCase();
    const ms = !q || (o.supplier_name || "").toLowerCase().includes(q) || (o.offer_name || "").toLowerCase().includes(q);
    const mst = statusFilter === "all" || orderStatusKey(o) === statusFilter;
    return ms && mst;
  });

  const totalAmount = filtered.filter(o => orderStatusKey(o) !== "cancelado").reduce((s, o) => s + (o.total_amount || 0), 0);

  if (loadingUser || isLoading) return <div className="p-6 space-y-3">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}</div>;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1400px] 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
            <ClipboardList size={18} className="text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Pedidos de Compra</h1>
            <p className="text-xs text-muted-foreground">{filtered.length} pedido(s){isAdmin ? " — vista global" : ""}</p>
          </div>
        </div>
      </div>

      {/* Mini stats */}
      {orders.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {[
            { label: "Total",          value: orders.length,                                                             cls: "text-foreground" },
            { label: "Borradores",     value: orders.filter(o => orderStatusKey(o) === "borrador").length,              cls: "text-muted-foreground" },
            ...(orders.some(o => ["revision_ic", "revision_me", "aprobado"].includes(orderStatusKey(o))) ? [
              { label: "En revisión",  value: orders.filter(o => ["revision_ic", "revision_me"].includes(orderStatusKey(o))).length, cls: "text-warning" },
              { label: "Aprobados",    value: orders.filter(o => orderStatusKey(o) === "aprobado").length,              cls: "text-primary" },
            ] : []),
            { label: "Enviados",       value: orders.filter(o => orderStatusKey(o) === "enviado_proveedor").length,     cls: "text-info" },
            { label: "Ofertados",      value: orders.filter(o => orderStatusKey(o) === "ofertado").length,              cls: "text-success" },
            { label: "Monto total",    value: `${totalAmount.toFixed(0)}`, cls: "text-success" },
          ].map(({ label, value, cls }) => (
            <div key={label} className="flex items-center gap-1.5 bg-muted/60 border border-border/50 rounded-lg px-3 py-1.5 text-xs">
              <span className={`font-bold text-sm ${cls}`}>{value}</span>
              <span className="text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>
      )}

      <FilterBar>
        <FilterSearch value={search} onChange={setSearch} placeholder="Proveedor o catálogo…" className="w-[240px]" />
        <FilterField icon={ListFilter} label="Estado del pedido">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[160px] h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </FilterField>
      </FilterBar>

      <div className="space-y-2">
        {filtered.length === 0 ? (
          <Card className="p-12 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-muted flex items-center justify-center">
              <ClipboardList size={22} className="text-muted-foreground opacity-60" />
            </div>
            <div>
              <p className="text-sm font-medium">
                {search || statusFilter !== "all" ? "Sin resultados" : "Aún no tienes pedidos"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {search || statusFilter !== "all"
                  ? "Intenta con otros filtros de búsqueda o estado."
                  : "Arma tu primer pedido de compra desde un catálogo de proveedor."}
              </p>
            </div>
            {!(search || statusFilter !== "all") && (
              <Link to="/procurement/Offers">
                <Button size="sm" variant="outline">Ir a Catálogos</Button>
              </Link>
            )}
          </Card>
        ) : filtered.map(order => {
          const status = STATUS_CONFIG[orderStatusKey(order)] || { label: order.status, className: "bg-muted/60 text-foreground border-border", borderL: "border-l-border" };
          return (
            <Card key={order.id} className={`p-4 hover:shadow-md transition-shadow border-l-4 ${status.borderL}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">Pedido #{order.id.slice(-6).toUpperCase()}</span>
                    <Badge className={`text-[10px] border status-blink ${status.className}`}>{orderFlowLabel(order)}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Truck size={11} /> {order.supplier_name}</span>
                    <span className="flex items-center gap-1"><Package size={11} /> {order.total_items || 0} ítems</span>
                    <span className="flex items-center gap-1"><DollarSign size={11} /> {order.currency || "USD"} {(order.total_amount || 0).toFixed(2)}</span>
                    {(order.created_at || order.created_date) && (
                      <span>{format(new Date(order.created_at || order.created_date), "dd MMM yyyy", { locale: es })}</span>
                    )}
                    {isAdmin && <span className="text-[10px] italic">por: {order.created_by}</span>}
                  </div>
                  {order.offer_name && <p className="text-[10px] text-muted-foreground">Catálogo: {order.offer_name}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {canDelete(order) && (
                    confirmDeleteId === order.id ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-destructive font-medium">¿Eliminar?</span>
                        <Button
                          size="sm" variant="destructive"
                          disabled={deleting}
                          onClick={() => handleDelete(order)}
                          className="h-7 px-2 text-xs"
                        >
                          {deleting ? "..." : "Sí"}
                        </Button>
                        <Button
                          size="sm" variant="outline"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-7 px-2 text-xs"
                        >
                          No
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm" variant="ghost"
                        onClick={() => setConfirmDeleteId(order.id)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Eliminar pedido"
                      >
                        <Trash2 size={14} />
                      </Button>
                    )
                  )}
                  <Link to={`/procurement/PurchaseOrderDetail/${order.id}`}>
                    <Button size="sm" variant="outline">
                      <ExternalLink size={13} className="mr-1.5" /> Ver detalle
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}