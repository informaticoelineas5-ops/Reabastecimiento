import React from "react";
import { Input } from "@/components/ui/input";
import { setLineValue } from "@/lib/orderReviewStore";

/**
 * Celda de la tabla de revisión del pedido: cantidad y nota de un rol (comercial, IC o M/E) en una línea.
 * `editQty` / `editNote`: si ese rol puede escribir ahora. Se guarda al salir del campo.
 * `placeholder`: la cantidad que vale hasta ahora (la del rol anterior), para que se vea de qué se parte.
 */
export default function OrderReviewCell({ orderId, itemId, roleKey, qty, note, editQty = false, editNote = false, placeholder }) {
  const save = (patch) => setLineValue(orderId, itemId, roleKey, patch);
  const hasQty = qty !== "" && qty != null;
  return (
    <div className="flex flex-col gap-1 min-w-[90px]">
      {editQty ? (
        <Input
          key={`q-${qty ?? ""}`}
          type="number" min={0} inputMode="decimal"
          defaultValue={hasQty ? qty : ""}
          placeholder={placeholder != null ? String(placeholder) : ""}
          aria-label="Cantidad"
          onBlur={e => { const v = e.target.value.trim(); if (v !== String(qty ?? "")) save({ qty: v === "" ? null : Number(v) }); }}
          className="h-7 w-20 text-xs text-center"
        />
      ) : (
        <span className={`font-semibold ${hasQty ? "" : "text-muted-foreground font-normal"}`}>{hasQty ? qty : "—"}</span>
      )}
      {editNote ? (
        <Input
          key={`n-${note ?? ""}`}
          defaultValue={note ?? ""}
          placeholder="Nota (motivo)"
          aria-label="Nota"
          onBlur={e => { const v = e.target.value.trim(); if (v !== (note ?? "")) save({ note: v }); }}
          className="h-6 text-[11px] min-w-[120px]"
        />
      ) : note ? (
        <span className="text-[10px] italic text-muted-foreground max-w-[160px] break-words">{note}</span>
      ) : null}
    </div>
  );
}
