import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { Plus, Package, Calendar, ChevronRight, FileSpreadsheet } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import ExistingCatalogNotice, { DEFAULT_VALID_DAYS, defaultValidUntil, todayLocal } from "@/components/procurement/ExistingCatalogNotice";

const STATUS_LABELS = {
  draft: "Borrador", imported: "Importado", partially_matched: "Asoc. parcial", fully_matched: "Asociado",
  ordered: "Con pedido", expired: "Vencido", archived: "Archivado",
};
const fmt = (d) => { try { return format(new Date(d), "dd MMM yyyy", { locale: es }); } catch { return d; } };
const createdOf = (o) => o.created_at ?? o.created_date ?? o.valid_from ?? "";

/**
 * Catálogos (listas de precios) de un proveedor: lista (el más reciente marcado como «Último») y registro de uno nuevo
 * con el proveedor ya fijado. Cada catálogo abre su detalle (importar, asociar, propuesta y pedido).
 */
export default function SupplierOffersDialog({ supplier, open, onClose }) {
  const navigate = useNavigate();
  const { isAuditor } = useProcurementUser();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ offer_name: "", valid_from: "", valid_until: "", notes: "" });
  const [saving, setSaving] = useState(false);

  const { data: all = [], isLoading } = useQuery({
    queryKey: ["supplier-offers"],
    queryFn: () => base44.entities.SupplierOffer.list("-created_date", 500),
    enabled: open,
  });

  const offers = useMemo(() => {
    if (!supplier) return [];
    return all
      .filter(o => (o.supplier_id && o.supplier_id === supplier.id) || o.supplier_name === supplier.name)
      .sort((a, b) => String(createdOf(b)).localeCompare(String(createdOf(a))));
  }, [all, supplier]);

  const today = todayLocal();

  // Nombre por defecto: proveedor + fecha + número consecutivo
  const defaultName = () => `${supplier.name} · ${format(new Date(), "dd-MM-yyyy")} · ${offers.length + 1}`;
  const startCreate = () => { setForm({ offer_name: defaultName(), valid_from: today, valid_until: defaultValidUntil(), notes: "" }); setCreating(true); };

  const handleCreate = async () => {
    if (!form.offer_name.trim() || !form.valid_until) return;
    setSaving(true);
    try {
      await base44.entities.SupplierOffer.create({
        supplier_name: supplier.name, supplier_id: supplier.id ?? null, default_currency: supplier.default_currency || "USD",
        offer_name: form.offer_name.trim(), valid_from: form.valid_from || null, valid_until: form.valid_until || null,
        notes: form.notes || null, status: "draft",
      });
      await queryClient.invalidateQueries({ queryKey: ["supplier-offers"] });
      toast({ title: "Catálogo registrado", description: "Ábrelo desde la lista para importar sus productos." });
      setCreating(false);
    } catch (err) {
      toast({ title: "No se pudo registrar el catálogo", description: friendlyError(err), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const close = () => { setCreating(false); onClose?.(); };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{creating ? `Registrando catálogo de ${supplier?.name}` : `Catálogos de ${supplier?.name}`}</DialogTitle>
          <DialogDescription className={creating ? "sr-only" : undefined}>
            {creating ? "Formulario para registrar un catálogo" : `${offers.length} catálogo(s). ${supplier?.is_active === false ? "Proveedor desactivado: no se pueden registrar catálogos nuevos." : "Pulsa uno para abrirlo e importar, asociar y armar el pedido."}`}
          </DialogDescription>
        </DialogHeader>

        {creating ? (
          <div className="space-y-3 overflow-y-auto">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Proveedor</label>
              <p className="mt-1 text-sm font-medium">{supplier?.name}</p>
            </div>
            <ExistingCatalogNotice catalogs={offers} onOpen={close} />
            <div>
              <label className="text-xs font-medium text-muted-foreground">Nombre del catálogo *</label>
              <Input value={form.offer_name} onChange={e => setForm(p => ({ ...p, offer_name: e.target.value }))} className="mt-1" autoFocus />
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
              <Button variant="outline" size="sm" onClick={() => setCreating(false)} disabled={saving}>Volver a la lista</Button>
              <Button size="sm" onClick={handleCreate} disabled={saving || !form.offer_name.trim() || !form.valid_until}>{saving ? "Guardando…" : "Registrar catálogo"}</Button>
            </div>
          </div>
        ) : (
          <>
            {!isAuditor && supplier?.is_active !== false && (
              <div className="flex justify-end gap-2">
                <Button size="sm" onClick={startCreate}><Plus size={14} className="mr-1.5" /> Registrar catálogo</Button>
              </div>
            )}
            <div className="space-y-2 overflow-y-auto pr-1">
              {isLoading ? (
                Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)
              ) : offers.length === 0 ? (
                <div className="py-10 text-center text-muted-foreground space-y-2">
                  <FileSpreadsheet size={30} className="mx-auto opacity-30" />
                  <p className="text-sm">Este proveedor aún no tiene catálogos. Registra el primero.</p>
                </div>
              ) : offers.map((o, i) => {
                const vencida = o.valid_until && o.valid_until < today;
                return (
                  <button key={o.id} onClick={() => { close(); navigate(`/procurement/SupplierOfferDetail/${o.id}`); }}
                    className={`w-full text-left rounded-lg border px-3 py-2.5 hover:bg-muted/40 transition-colors flex items-center gap-3 ${i === 0 ? "border-primary/50 bg-primary/5" : "border-border"}`}>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm truncate">{o.offer_name}</span>
                        {i === 0 && <Badge className="text-[10px] bg-primary text-primary-foreground">Último catálogo</Badge>}
                        <Badge variant="outline" className="text-[10px]">{STATUS_LABELS[o.status] ?? o.status}</Badge>
                        {vencida && <Badge variant="outline" className="text-[10px] text-warning border-warning">Vencido</Badge>}
                      </div>
                      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Package size={11} /> {o.valid_rows || 0} ítems</span>
                        <span className="flex items-center gap-1"><Calendar size={11} />
                          {o.valid_from ? fmt(o.valid_from) : "sin fecha"}{o.valid_until ? ` → ${fmt(o.valid_until)}` : ""}
                        </span>
                        {createdOf(o) && <span>registrado el {fmt(createdOf(o))}</span>}
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-muted-foreground shrink-0" />
                  </button>
                );
              })}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
