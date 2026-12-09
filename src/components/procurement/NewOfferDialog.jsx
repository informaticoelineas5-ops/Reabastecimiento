import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import SearchSelect from "@/components/common/SearchSelect";
import { format } from "date-fns";
import ExistingCatalogNotice, { DEFAULT_VALID_DAYS, defaultValidUntil, todayLocal } from "@/components/procurement/ExistingCatalogNotice";

/**
 * Registrar un catálogo (lista de precios del proveedor) desde la vista «Catálogos»: se elige el proveedor (con buscador)
 * y se rellenan los datos de cabecera. Es el mismo registro que en Proveedores → Ver catálogos → «Registrar catálogo».
 * Después el catálogo se abre desde la lista para importar sus productos (archivo o entrada manual), asociar y armar el pedido.
 * «Precios válidos hasta» es obligatoria; viene propuesta a 30 días.
 */
export default function NewOfferDialog({ open, onClose, suppliers = [], onCreated }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const today = todayLocal();
  const [supplierId, setSupplierId] = useState("");
  const [form, setForm] = useState({ offer_name: "", valid_from: today, valid_until: defaultValidUntil(), notes: "" });
  const [nameTouched, setNameTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: all = [] } = useQuery({
    queryKey: ["supplier-offers"],
    queryFn: () => base44.entities.SupplierOffer.list("-created_date", 500),
    enabled: open,
  });

  const activos = suppliers.filter(s => s.is_active !== false);
  const chosen = activos.find(s => s.id === supplierId) ?? null;
  const delProveedor = chosen ? all.filter(o => (o.supplier_id && o.supplier_id === chosen.id) || o.supplier_name === chosen.name) : [];

  // Nombre por defecto: proveedor + fecha + número consecutivo (hasta que el usuario lo cambie)
  useEffect(() => {
    if (!chosen || nameTouched) return;
    const n = all.filter(o => (o.supplier_id && o.supplier_id === chosen.id) || o.supplier_name === chosen.name).length + 1;
    setForm(p => ({ ...p, offer_name: `${chosen.name} · ${format(new Date(), "dd-MM-yyyy")} · ${n}` }));
  }, [chosen, all, nameTouched]);

  const reset = () => { setSupplierId(""); setNameTouched(false); setForm({ offer_name: "", valid_from: today, valid_until: defaultValidUntil(), notes: "" }); };
  const close = () => { reset(); onClose?.(); };

  const handleCreate = async () => {
    if (!chosen || !form.offer_name.trim() || !form.valid_until) return;
    setSaving(true);
    try {
      const created = await base44.entities.SupplierOffer.create({
        supplier_name: chosen.name, supplier_id: chosen.id ?? null, default_currency: chosen.default_currency || "USD",
        offer_name: form.offer_name.trim(), valid_from: form.valid_from || null, valid_until: form.valid_until || null,
        notes: form.notes || null, status: "draft",
      });
      await queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });
      toast({ title: "Catálogo registrado", description: "Ábrelo desde la lista para cargar sus productos (archivo o entrada manual)." });
      onCreated?.(created);
      close();
    } catch (err) {
      toast({ title: "No se pudo registrar el catálogo", description: friendlyError(err), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar catálogo</DialogTitle>
          <DialogDescription>La lista de productos y precios que manda el proveedor para que elijas qué pedir. Si ya te ofrece cantidades concretas para comprar ahora, regístralo en Ofertas, no aquí.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Proveedor *</label>
            <SearchSelect className="mt-1" size="md" value={supplierId} onChange={setSupplierId}
              options={activos.map(s => ({ value: s.id, label: s.name }))} placeholder="Buscar proveedor…" />
          </div>
          {chosen && <ExistingCatalogNotice catalogs={delProveedor} onOpen={close} />}
          <div>
            <label className="text-xs font-medium text-muted-foreground">Nombre del catálogo *</label>
            <Input value={form.offer_name} onChange={e => { setNameTouched(true); setForm(p => ({ ...p, offer_name: e.target.value })); }} className="mt-1" disabled={!chosen} placeholder={chosen ? "" : "Elige primero el proveedor"} />
            <p className="mt-1 text-[11px] text-muted-foreground">Ya viene con el proveedor, la fecha y un número; puedes cambiarlo.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Precios válidos desde</label>
              <Input type="date" value={form.valid_from} onChange={e => setForm(p => ({ ...p, valid_from: e.target.value }))} className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Precios válidos hasta *</label>
              <Input type="date" min={form.valid_from || undefined} value={form.valid_until} onChange={e => setForm(p => ({ ...p, valid_until: e.target.value }))} className="mt-1" />
              <p className="mt-1 text-[11px] text-muted-foreground">Viene a {DEFAULT_VALID_DAYS} días; cámbiala si el proveedor dice otra fecha.</p>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Observaciones</label>
            <Input placeholder="Notas opcionales…" value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} className="mt-1" />
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="outline" size="sm" onClick={close} disabled={saving}>Cancelar</Button>
            <Button size="sm" onClick={handleCreate} disabled={saving || !chosen || !form.offer_name.trim() || !form.valid_until}>{saving ? "Guardando…" : "Registrar catálogo"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
