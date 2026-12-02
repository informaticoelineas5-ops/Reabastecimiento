import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { finalizePurchaseOrder } from "@/api/reabApiClient";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { Save, AlertTriangle } from "lucide-react";
import { runThrottled } from "@/utils/throttledWrites";
import { friendlyError } from "@/utils/apiErrors";

export default function EditOrderDialog({ open, onClose, order, items }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const [orderForm, setOrderForm] = useState({});
  const [itemForms, setItemForms] = useState([]);

  useEffect(() => {
    if (order) {
      setOrderForm({
        supplier_name: order.supplier_name || "",
        currency:      order.currency || "USD",
        exchange_rate: order.exchange_rate || 1,
      });
    }
  }, [order]);

  useEffect(() => {
    if (items) {
      setItemForms(items.map(i => ({
        id:                    i.id,
        product_name:          i.product_name || "",
        internal_product_code: i.internal_product_code || "",
        final_qty:             i.final_qty ?? 0,
        unit_cost:             i.unit_cost ?? 0,
        status:                i.status || "included",
        pack_multiple:         i.pack_multiple ?? 1,
        min_qty:               i.min_qty ?? 1,
      })));
    }
  }, [items]);

  const updateItem = (id, field, value) => {
    setItemForms(prev => prev.map(it => {
      if (it.id !== id) return it;
      const updated = { ...it, [field]: value };
      if (field === "final_qty" || field === "unit_cost") {
        updated.subtotal = (parseFloat(updated.final_qty) || 0) * (parseFloat(updated.unit_cost) || 0);
      }
      return updated;
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Proveedor y moneda no se editan aquí; solo se guardan las líneas que cambiaron
      const original = new Map((items || []).map(i => [i.id, i]));
      const changed = itemForms.filter(it => {
        const o = original.get(it.id);
        if (!o) return false;
        return (parseFloat(it.final_qty) || 0) !== (o.final_qty ?? 0)
          || (parseFloat(it.unit_cost) || 0) !== (o.unit_cost ?? 0)
          || it.status !== (o.status || "included")
          || it.product_name !== (o.product_name || "")
          || it.internal_product_code !== (o.internal_product_code || "");
      });
      if (changed.length) {
        await runThrottled(changed.map(it => () =>
          base44.entities.PurchaseOrderItem.update(it.id, {
            product_name:          it.product_name,
            internal_product_code: it.internal_product_code,
            final_qty:             parseFloat(it.final_qty) || 0,
            unit_cost:             parseFloat(it.unit_cost) || 0,
            status:                it.status,
          })
        ));
        await finalizePurchaseOrder(order.id);
      }
      queryClient.invalidateQueries({ queryKey: ["purchase-order", order.id] });
      queryClient.invalidateQueries({ queryKey: ["purchase-order-items", order.id] });
      queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      toast({ title: changed.length ? "Pedido actualizado" : "Sin cambios", description: changed.length ? `${changed.length} línea(s) guardada(s).` : undefined });
      onClose();
    } catch (err) {
      toast({ title: "No se pudieron guardar los cambios", description: friendlyError(err), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar Pedido #{order?.id?.slice(-6)?.toUpperCase()}</DialogTitle>
        </DialogHeader>

        {/* Datos del pedido (solo lectura) */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Datos del Pedido</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="space-y-0.5"><p className="text-xs text-muted-foreground">Proveedor</p><p className="font-medium">{orderForm.supplier_name || "—"}</p></div>
            <div className="space-y-0.5"><p className="text-xs text-muted-foreground">Moneda</p><p className="font-medium">{orderForm.currency || "—"}</p></div>
          </div>
        </div>

        {/* Líneas */}
        <div className="space-y-3 mt-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Líneas del Pedido ({itemForms.length})</p>
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/60 border-b border-border">
                    {["Código", "Producto", "Cantidad", "Precio unit.", "Subtotal", "Estado"].map(h => (
                      <th key={h} className="px-2 py-2 text-left font-medium text-muted-foreground whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {itemForms.map((it, idx) => {
                    const excluded     = it.status === "excluded";
                    const subtotal     = excluded ? 0 : (parseFloat(it.final_qty) || 0) * (parseFloat(it.unit_cost) || 0);
                    const packMultiple = it.pack_multiple ?? 1;
                    const minQty       = it.min_qty ?? 1;
                    const qty          = parseFloat(it.final_qty) || 0;
                    const multWarn     = packMultiple > 1 && qty > 0 && qty % packMultiple !== 0;
                    const minWarn      = qty > 0 && qty < minQty;
                    const hasWarn      = multWarn || minWarn;
                    return (
                      <tr key={it.id} className={`border-b border-border/50 ${excluded ? "opacity-50 bg-muted/20" : idx % 2 === 0 ? "" : "bg-muted/10"}`}>
                        <td className="px-2 py-1.5">
                          <Input value={it.internal_product_code} onChange={e => updateItem(it.id, "internal_product_code", e.target.value)} className="h-6 text-xs w-24 font-mono" />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input value={it.product_name} onChange={e => updateItem(it.id, "product_name", e.target.value)} className={`h-6 text-xs min-w-[160px] ${excluded ? "line-through" : ""}`} />
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex flex-col gap-0.5">
                            <Input
                              type="number"
                              min={0}
                              step={packMultiple > 1 ? packMultiple : 1}
                              value={it.final_qty}
                              onChange={e => updateItem(it.id, "final_qty", e.target.value)}
                              className={`h-6 text-xs w-20 text-center ${hasWarn ? "border-warning/60 focus-visible:ring-warning/60" : ""}`}
                            />
                            {multWarn && <span className="text-warning text-[10px] whitespace-nowrap">Múlt: {packMultiple}</span>}
                            {minWarn  && <span className="text-warning text-[10px] whitespace-nowrap">Mín: {minQty}</span>}
                          </div>
                        </td>
                        <td className="px-2 py-1.5">
                          <Input type="number" value={it.unit_cost} onChange={e => updateItem(it.id, "unit_cost", e.target.value)} className="h-6 text-xs w-24" />
                        </td>
                        <td className="px-2 py-1.5 font-semibold whitespace-nowrap">
                          {subtotal.toFixed(2)}
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={it.status}
                            onChange={e => updateItem(it.id, "status", e.target.value)}
                            className="h-6 text-xs border border-input rounded px-1 bg-background"
                          >
                            <option value="included">Incluido</option>
                            <option value="excluded">Excluido</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/40 border-t-2 border-border">
                    <td colSpan={4} className="px-2 py-2 text-right text-xs font-semibold">Total estimado:</td>
                    <td className="px-2 py-2 font-bold text-sm whitespace-nowrap">
                      {orderForm.currency || "USD"} {itemForms.filter(i => i.status !== "excluded").reduce((s, i) => s + (parseFloat(i.final_qty) || 0) * (parseFloat(i.unit_cost) || 0), 0).toFixed(2)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <AlertTriangle size={11} className="text-warning" />
            Cambia cantidades y precios, o marca «Excluido» las líneas que no se pedirán. Las líneas excluidas no cuentan en el total ni van al PDF.
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button variant="outline" size="sm" onClick={onClose}>Cancelar</Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            <Save size={13} className="mr-1.5" />
            {saving ? "Guardando..." : "Guardar Cambios"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
