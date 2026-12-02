import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import { ESTADOS_OFERTA, PRIORIDADES_OFERTA } from "@/data/catalogos";
import { saveWithPending, mergePending } from "@/lib/pendingFields";

/**
 * Seguimiento comercial de una oferta (lo que hoy llevan los comerciales en la hoja «BD OP»):
 * estado, prioridad, notas de Compras y de Inteligencia Comercial y enlace al análisis de IC.
 * Los campos son nuevos: si el servidor aún no los admite se guardan en este navegador (ver lib/pendingFields.js).
 */
export default function OfferTrackingDialog({ open, onClose, offer }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !offer) return;
    const o = mergePending("SupplierOffer", offer);
    setForm({
      commercial_status: o.commercial_status ?? "", priority: o.priority != null ? String(o.priority) : "",
      purchase_notes: o.purchase_notes ?? "", ic_notes: o.ic_notes ?? "", ic_analysis_url: o.ic_analysis_url ?? "",
    });
  }, [open, offer]);

  const set = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await saveWithPending({
        entity: "SupplierOffer", id: offer.id,
        save: (p) => base44.entities.SupplierOffer.update(offer.id, p),
        base: {},
        optional: {
          commercial_status: form.commercial_status || null,
          priority: form.priority ? Number(form.priority) : null,
          purchase_notes: form.purchase_notes.trim() || null,
          ic_notes: form.ic_notes.trim() || null,
          ic_analysis_url: form.ic_analysis_url.trim() || null,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });
      await queryClient.invalidateQueries({ queryKey: ["supplier-offer"] });
      toast({ title: "Seguimiento guardado" });
      onClose?.();
    } catch (err) {
      toast({ title: "No se pudo guardar el seguimiento", description: friendlyError(err), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Seguimiento de la oferta</DialogTitle>
          <DialogDescription>{offer?.offer_name} · {offer?.supplier_name}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Estado</Label>
              <Select value={form.commercial_status || "_none"} onValueChange={(v) => set("commercial_status")(v === "_none" ? "" : v)}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Sin estado" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">— Sin estado</SelectItem>
                  {ESTADOS_OFERTA.map(e => <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Prioridad (1 = urgente)</Label>
              <Select value={form.priority || "_none"} onValueChange={(v) => set("priority")(v === "_none" ? "" : v)}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">—</SelectItem>
                  {PRIORIDADES_OFERTA.map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Notas de Compras</Label>
            <Textarea rows={3} value={form.purchase_notes ?? ""} onChange={e => set("purchase_notes")(e.target.value)}
              placeholder="Solvencia y condiciones de entrega del proveedor…" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Notas de Inteligencia Comercial</Label>
            <Textarea rows={3} value={form.ic_notes ?? ""} onChange={e => set("ic_notes")(e.target.value)}
              placeholder="Competitividad en precio y demanda frente a la plataforma…" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Enlace al análisis de IC</Label>
            <Input value={form.ic_analysis_url ?? ""} onChange={e => set("ic_analysis_url")(e.target.value)} placeholder="https://…" className="h-9" />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button size="sm" onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
