import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import { createCredit } from "@/api/commercialClient";
import { parseAmount } from "@/components/operations/AddPaymentDialog";

const money = (n, c) => `${Number(n || 0).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c || ""}`.trim();
const fmtAmount = (n) => (n ? Number(n).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }) : "");

/**
 * Crear un crédito a favor ya enlazado a una operación (proveedor y código de operación puestos).
 * Se abre al desestimar una operación con pagos o desde una incidencia de cantidad/calidad.
 * `defaults`: { amount?, concept?, reference_doc? }. `why`: frase que explica por qué se propone.
 */
export default function CreditFromOperationDialog({ open, onClose, op, defaults, why }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ amount: "", reference_doc: "", concept: "" });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setF({ amount: fmtAmount(defaults?.amount), reference_doc: defaults?.reference_doc ?? "", concept: defaults?.concept ?? "" });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- solo al abrir, para no pisar lo que se escribe
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }));
  const parsed = parseAmount(f.amount);
  const amountError = parsed.error ?? (f.amount && !(parsed.value > 0) ? "El importe tiene que ser mayor que 0." : null);
  const ok = parsed.value > 0 && !parsed.error && f.concept.trim().length >= 3;
  const supplierName = op?.supplier_name ?? "el proveedor";

  const save = async () => {
    setSaving(true);
    try {
      await createCredit({
        supplier_id: op.supplier_id, amount: parsed.value, currency: op.currency || "USD", status: "Pendiente",
        operation_code: op.code, concept: f.concept.trim(), ...(f.reference_doc.trim() ? { reference_doc: f.reference_doc.trim() } : {}),
      });
      await qc.invalidateQueries({ queryKey: ["supplier-credits"] });
      toast({ title: "Crédito a favor registrado", description: `${money(parsed.value, op.currency)} de ${supplierName}. Lo verás en Proveedores → Créditos a favor.` });
      onClose();
    } catch (err) {
      if (err?.status === 403) {
        toast({ title: "Tu usuario no puede registrar créditos a favor",
          description: `Pide a administración que lo registre: ${money(parsed.value, op.currency)} de ${supplierName}, operación ${op.code}.`, variant: "destructive" });
      } else {
        toast({ title: "No se pudo registrar el crédito", description: friendlyError(err), variant: "destructive" });
      }
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>¿Crear crédito a favor?</DialogTitle>
          <DialogDescription>{why} El crédito queda <strong>pendiente</strong> hasta que {supplierName} lo aplique en otra compra.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><Label className="text-xs">Proveedor</Label><p className="truncate text-sm font-medium">{supplierName}</p></div>
          <div className="space-y-1"><Label className="text-xs">Operación</Label><p className="font-mono text-sm">{op?.code}</p></div>
          <div className="space-y-1">
            <Label htmlFor="cr-amount" className="text-xs">Importe ({op?.currency || "USD"}) *</Label>
            <Input id="cr-amount" inputMode="decimal" value={f.amount} onChange={set("amount")} placeholder="Ej.: 469,20" className="h-9" aria-invalid={!!amountError} />
            {amountError && <p className="text-xs text-destructive">{amountError}</p>}
          </div>
          <div className="space-y-1"><Label htmlFor="cr-doc" className="text-xs">Documento de referencia</Label><Input id="cr-doc" value={f.reference_doc} onChange={set("reference_doc")} placeholder="Factura, nota de crédito…" className="h-9" /></div>
          <div className="col-span-2 space-y-1"><Label htmlFor="cr-concept" className="text-xs">Concepto *</Label><Input id="cr-concept" value={f.concept} onChange={set("concept")} className="h-9" /></div>
        </div>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Ahora no</Button>
          <Button size="sm" disabled={!ok || saving} onClick={save}>{saving ? "Guardando…" : "Crear crédito a favor"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
