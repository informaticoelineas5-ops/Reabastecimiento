import React from "react";
import { Check, ArrowRight } from "lucide-react";
import { QUOTE_STATUS, QUOTE_MAIN_STEPS, quoteStatusLabel } from "@/utils/quoteFlow";
import { toneClass } from "@/data/catalogos";

/** Chip del estado de una Oferta. */
export function QuoteStatusBadge({ status, className = "" }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${toneClass(QUOTE_STATUS[status]?.tone)} ${className}`}>
      {quoteStatusLabel(status)}
    </span>
  );
}

const SHORT = {
  en_proceso: "En proceso", pendiente_propuesta_comercial: "Propuesta comercial", pendiente_ic: "Revisión IC",
  pendiente_me: "Revisión M/E", aprobado: "Aprobada",
};

/** Barra de pasos del camino principal. Los estados laterales (rechazo, concurrencia…) se muestran como aviso debajo. */
export function QuoteStepper({ status, reason }) {
  const mainIdx = QUOTE_MAIN_STEPS.indexOf(status);
  // En un rechazo, el paso donde se paró: IC o M/E
  const stoppedAt = status === "rechazado_ic" ? 1 : status === "rechazado_me" ? 2 : status === "pendiente_propuesta_comercial" ? 0 : -1;
  const curIdx = mainIdx >= 0 ? mainIdx : stoppedAt;
  const side = mainIdx < 0;
  return (
    <div className="space-y-2">
      <div className="flex items-center overflow-x-auto py-1">
        {QUOTE_MAIN_STEPS.map((k, i) => {
          const done = !side ? i < curIdx || (k === "aprobado" && status === "aprobado") : i < curIdx;
          const cur = i === curIdx && !done;
          const bad = cur && side;
          return (
            <React.Fragment key={k}>
              <div className="flex flex-shrink-0 flex-col items-center">
                <div className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold ${
                  done ? "border-primary bg-primary text-primary-foreground"
                    : bad ? "border-destructive bg-destructive/10 text-destructive"
                    : cur ? "border-primary bg-primary/15 text-primary" : "border-border bg-muted text-muted-foreground"}`}>
                  {done ? <Check size={11} /> : i + 1}
                </div>
                <span className={`mt-0.5 whitespace-nowrap text-[10px] font-medium ${bad ? "text-destructive" : cur ? "text-primary" : done ? "text-foreground" : "text-muted-foreground"}`}>{SHORT[k]}</span>
              </div>
              {i < QUOTE_MAIN_STEPS.length - 1 && <div className={`mx-1 mb-3.5 h-0.5 min-w-[14px] flex-1 rounded ${i < curIdx ? "bg-primary" : "bg-border"}`} />}
            </React.Fragment>
          );
        })}
      </div>
      {side && (
        <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${toneClass(QUOTE_STATUS[status]?.tone)}`}>
          <ArrowRight size={13} className="mt-0.5 shrink-0" />
          <p><strong>{quoteStatusLabel(status)}.</strong>{reason ? <> Motivo: {reason}</> : null}</p>
        </div>
      )}
    </div>
  );
}
