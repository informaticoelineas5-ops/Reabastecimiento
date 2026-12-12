import React from "react";
import { Check } from "lucide-react";
import { stepsFor, getOrderStepIndex } from "@/utils/orderFlow";

// Barra de pasos del pedido: Borrador → (Revisión IC → Revisión M/E → Aprobado, con la revisión activa) → Enviado al proveedor → Ofertado. Tras «Ofertado» el seguimiento sigue en la Oferta.
export default function OrderStageStepper({ order, hasQuote = false }) {
  const idx = getOrderStepIndex(order, { hasQuote });
  if (idx < 0) return null;
  const STEPS = stepsFor(order);
  return (
    <div className="flex items-center overflow-x-auto py-1">
      {STEPS.map((st, i) => {
        const done = i < idx || (i === STEPS.length - 1 && idx === i);
        const cur = i === idx && !done;
        return (
          <React.Fragment key={st.key}>
            <div className="flex flex-shrink-0 flex-col items-center">
              <div className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold transition-all ${
                done ? "border-primary bg-primary text-primary-foreground" : cur ? "border-primary bg-primary/15 text-primary" : "border-border bg-muted text-muted-foreground"}`}>
                {done ? <Check size={10} /> : i + 1}
              </div>
              <span className={`mt-0.5 whitespace-nowrap text-[10px] font-medium ${cur ? "text-primary" : done ? "text-foreground" : "text-muted-foreground"}`}>{st.label}</span>
            </div>
            {i < STEPS.length - 1 && <div className={`mx-1 mb-3.5 h-0.5 min-w-[16px] flex-1 rounded ${i < idx ? "bg-primary" : "bg-border"}`} />}
          </React.Fragment>
        );
      })}
    </div>
  );
}
