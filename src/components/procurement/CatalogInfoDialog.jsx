import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";

/**
 * Datos de cabecera de un catálogo del proveedor (recurso `SupplierOffer` en la API): nombre, vigencia y observaciones.
 * «Vigente hasta» es obligatoria (rediseño de compras, nov‑2026); sirve también para fechar catálogos antiguos sin fecha.
 * El estado comercial, la prioridad y las notas de IC ya no viven aquí: pasan a la Oferta del proveedor.
 */
export default function CatalogInfoDialog({ open, onClose, catalog }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState({ offer_name: "", valid_from: "", valid_until: "", notes: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !catalog) return;
    setForm({
      offer_name: catalog.offer_name ?? "",
      valid_from: String(catalog.valid_from ?? "").slice(0, 10),
      valid_until: String(catalog.valid_until ?? "").slice(0, 10),
      notes: catalog.notes ?? "",
    });
  }, [open, catalog]);

  const set = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));
  const valid = form.offer_name.trim() && form.valid_until && (!form.valid_from || form.valid_from <= form.valid_until);

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      await base44.entities.SupplierOffer.update(catalog.id, {
        offer_name: form.offer_name.trim(),
        valid_from: form.valid_from || null,
        valid_until: form.valid_until,
        notes: form.notes.trim() || null,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["supplier-offers"] }),
        queryClient.invalidateQueries({ queryKey: ["supplier-offer"] }),
      ]);
      toast({ title: "Catálogo actualizado" });
      onClose?.();
    } catch (err) {
      toast({ title: "No se pudo guardar el catálogo", description: friendlyError(err), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onClose?.(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Datos del catálogo</DialogTitle>
          <DialogDescription>Nombre, hasta cuándo valen sus precios y observaciones. La fecha «Precios válidos hasta» es obligatoria.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label htmlFor="cat-name" className="text-xs font-medium text-muted-foreground">Nombre del catálogo *</label>
            <Input id="cat-name" value={form.offer_name} onChange={set("offer_name")} className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cat-from" className="text-xs font-medium text-muted-foreground">Precios válidos desde</label>
              <Input id="cat-from" type="date" value={form.valid_from} onChange={set("valid_from")} className="mt-1" />
            </div>
            <div>
              <label htmlFor="cat-until" className="text-xs font-medium text-muted-foreground">Precios válidos hasta *</label>
              <Input id="cat-until" type="date" min={form.valid_from || undefined} value={form.valid_until} onChange={set("valid_until")} className="mt-1" />
            </div>
          </div>
          {form.valid_from && form.valid_until && form.valid_from > form.valid_until && (
            <p className="text-xs text-destructive">«Precios válidos hasta» no puede ser anterior a «Precios válidos desde».</p>
          )}
          <div>
            <label htmlFor="cat-notes" className="text-xs font-medium text-muted-foreground">Observaciones</label>
            <Input id="cat-notes" placeholder="Notas opcionales…" value={form.notes} onChange={set("notes")} className="mt-1" />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button size="sm" onClick={save} disabled={saving || !valid}>{saving ? "Guardando…" : "Guardar"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
