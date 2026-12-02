import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ESTADOS_PAGO } from "@/data/catalogos";
import { useNomenclator } from "@/hooks/useNomenclator";

/** Formulario de una cuota. No valida totales: eso lo hace el servidor (la suma no puede superar el total acordado). */
export default function AddPaymentDialog({ open, onClose, onSubmit, saving, defaultCurrency = "USD", nextN, simple = false }) {
  // Listas de «Validación de Datos»
  const MONEDAS = useNomenclator("moneda").options;
  const FORMAS_PAGO = useNomenclator("forma_pago").options;
  const [f, setF] = useState({});
  useEffect(() => {
    if (open) setF({ date: new Date().toISOString().slice(0, 10), amount: "", currency: defaultCurrency, method: "Transferencia exterior", status: "pagado" });
  }, [open, defaultCurrency]);
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));
  const ok = f.date && Number(f.amount) > 0 && f.currency;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar cuota {nextN ? `${nextN} de 3` : ""}</DialogTitle>
          <DialogDescription>El servidor comprueba que los pagos no superen el total acordado.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><Label className="text-xs">Fecha</Label><Input type="date" value={f.date ?? ""} onChange={e => set("date")(e.target.value)} className="h-9" /></div>
          {!simple && <div className="space-y-1"><Label className="text-xs">Estado</Label>
            <Select value={f.status} onValueChange={set("status")}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{ESTADOS_PAGO.map(e => <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>}
          <div className="space-y-1"><Label className="text-xs">Monto</Label><Input type="number" min="0" step="0.01" value={f.amount ?? ""} onChange={e => set("amount")(e.target.value)} className="h-9" /></div>
          <div className="space-y-1"><Label className="text-xs">Moneda</Label>
            <Select value={f.currency} onValueChange={set("currency")}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{[...new Set([f.currency, ...MONEDAS].filter(Boolean))].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {!simple && <div className="col-span-2 space-y-1"><Label className="text-xs">Forma de pago</Label>
            <Select value={f.method} onValueChange={set("method")}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{[...new Set([f.method, ...FORMAS_PAGO].filter(Boolean))].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </div>}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button size="sm" disabled={!ok || saving} onClick={() => onSubmit({ ...f, amount: Number(f.amount) })}>{saving ? "Guardando…" : "Registrar"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
