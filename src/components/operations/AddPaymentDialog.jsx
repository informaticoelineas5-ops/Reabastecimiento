import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ESTADOS_PAGO } from "@/data/catalogos";
import { useNomenclator } from "@/hooks/useNomenclator";

/** Formulario de una cuota. Avisa antes si el monto no se entiende o pasa de lo pendiente; el servidor vuelve a comprobarlo. */
const fmt = (n) => Number(n).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Lee un monto escrito como lo haría una persona: «469,20», «469.20», «1.876,80» o «1,876.80».
 * Si hay punto y coma, el último es el decimal. Devuelve { value } o { error } con el motivo en palabras.
 */
export function parseAmount(raw) {
  const t = String(raw ?? "").trim().replace(/\s/g, "");
  if (!t) return { value: null };
  if (/[^\d.,]/.test(t)) return { error: "Escribe solo números. Para los decimales usa coma o punto (por ejemplo 469,20)." };
  const lastDot = t.lastIndexOf("."), lastComma = t.lastIndexOf(",");
  const dec = Math.max(lastDot, lastComma);
  let norm;
  if (lastDot >= 0 && lastComma >= 0) norm = t.slice(0, dec).replace(/[.,]/g, "") + "." + t.slice(dec + 1);
  else if (dec >= 0) {
    const sep = t[dec], parts = t.split(sep);
    // «1.876.800» o «1,876,800»: separadores de miles; un solo separador = decimales
    norm = parts.length > 2 ? parts.join("") : parts[0] + "." + parts[1];
  } else norm = t;
  const n = Number(norm);
  if (!isFinite(n)) return { error: "Ese monto no se entiende. Escríbelo así: 469,20" };
  if ((norm.split(".")[1] ?? "").length > 2) return { error: "Usa como mucho 2 decimales (céntimos)." };
  return { value: n };
}

export default function AddPaymentDialog({ open, onClose, onSubmit, saving, defaultCurrency = "USD", nextN, simple = false, total, paid = 0, terms }) {
  // Porcentajes de la condición de pago («20% confirmación / 80% antes de la llegada») → montos sugeridos
  const tot = Number(total) || 0;
  const tramos = tot > 0 ? [...String(terms ?? "").matchAll(/(\d+(?:[.,]\d+)?)\s*%\s*([^/%\d]*)/g)]
    .map(m => ({ pct: Number(m[1].replace(",", ".")), what: m[2].trim().replace(/[,;.]$/, ""), amount: Math.round(tot * Number(m[1].replace(",", ".")) ) / 100 })) : [];
  const pendiente = Math.max(0, Math.round((tot - Number(paid || 0)) * 100) / 100);
  // Listas de «Validación de Datos»
  const MONEDAS = useNomenclator("moneda").options;
  const FORMAS_PAGO = useNomenclator("forma_pago").options;
  const [f, setF] = useState({});
  useEffect(() => {
    if (open) setF({ date: new Date().toISOString().slice(0, 10), amount: "", currency: defaultCurrency, method: "Transferencia exterior", status: "pagado" });
  }, [open, defaultCurrency]);
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));
  const parsed = parseAmount(f.amount);
  const excede = parsed.value != null && tot > 0 && parsed.value > pendiente + 0.001;
  const amountError = parsed.error || (parsed.value === 0 ? "El monto tiene que ser mayor que 0." : null)
    || (excede ? `Es más de lo que queda por pagar (${fmt(pendiente)} ${f.currency || defaultCurrency}). Revisa el monto: ¿pusiste los decimales sin coma ni punto?` : null);
  const ok = f.date && parsed.value > 0 && !amountError && f.currency;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar cuota {nextN ? `${nextN} de 3` : ""}</DialogTitle>
          <DialogDescription>Registra un pago ya hecho al proveedor. La suma de las cuotas no puede pasar del total ({fmt(tot)} {defaultCurrency}).</DialogDescription>
        </DialogHeader>
        {tot > 0 && tramos.length === 0 && Number(paid) === 0 && (
          <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            {terms ? `La condición «${terms}» no indica porcentajes, así que escribe el monto a mano.` : "Esta operación aún no tiene condición de pago. Si la eliges en «Pagos», aquí te propondré los montos (por ejemplo 20 % y 80 %)."}
          </p>
        )}
        {(tramos.length > 0 || (pendiente > 0 && Number(paid) > 0)) && (
          <div className="space-y-1.5 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
            {tramos.length > 0 && <p className="text-muted-foreground">Según la condición de pago <strong className="text-foreground">«{terms}»</strong>:</p>}
            <div className="flex flex-wrap gap-1.5">
              {tramos.map((t, i) => (
                <button key={i} type="button" onClick={() => set("amount")(String(t.amount))}
                  className={`rounded-full border px-2.5 py-1 hover:border-primary hover:bg-primary/5 ${i === (nextN ?? 1) - 1 ? "border-primary/50 font-semibold" : ""}`}>
                  {t.pct}%{t.what ? ` · ${t.what}` : ""} = {fmt(t.amount)}
                </button>
              ))}
              {pendiente > 0 && Number(paid) > 0 && (
                <button type="button" onClick={() => set("amount")(String(pendiente))} className="rounded-full border px-2.5 py-1 hover:border-primary hover:bg-primary/5">
                  Lo que queda = {fmt(pendiente)}
                </button>
              )}
            </div>
            <p className="text-muted-foreground">Pulsa uno para ponerlo como monto (puedes cambiarlo).</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><Label className="text-xs">Fecha</Label><Input type="date" value={f.date ?? ""} onChange={e => set("date")(e.target.value)} className="h-9" /></div>
          {!simple && <div className="space-y-1"><Label className="text-xs">Estado</Label>
            <Select value={f.status} onValueChange={set("status")}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{ESTADOS_PAGO.map(e => <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>}
          <div className="space-y-1"><Label className="text-xs">Monto</Label>
            <Input inputMode="decimal" placeholder="Ej. 469,20" value={f.amount ?? ""} onChange={e => set("amount")(e.target.value)}
              aria-invalid={!!amountError} className={`h-9 ${amountError ? "border-destructive focus-visible:ring-destructive" : ""}`} />
            {amountError
              ? <p className="text-[11px] leading-snug text-destructive">{amountError}</p>
              : parsed.value > 0 && <p className="text-[11px] text-muted-foreground">Se registrarán {fmt(parsed.value)} {f.currency || defaultCurrency}</p>}
          </div>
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
          <Button size="sm" disabled={!ok || saving} onClick={() => onSubmit({ ...f, amount: parsed.value })}>{saving ? "Guardando…" : "Registrar"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
