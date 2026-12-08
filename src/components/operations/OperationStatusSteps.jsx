import React from "react";
import { Check, PauseCircle, XCircle } from "lucide-react";
import { stepsFor, OP_EXIT_FINAL, OP_EXIT_PAUSE, OP_RETIRED, stepHint } from "@/utils/operationFlow";

/**
 * Progreso de la operación según su tipo. Importación se agrupa por fases (Pago → Producción → Embarque → Tránsito →
 * Importadora → Puerto → Recibido); los demás tipos muestran sus pasos tal cual. Pospuesta/Desestimada se ven como aviso.
 */
export default function OperationStatusSteps({ status, flowType = "importacion", pausedFrom }) {
  const steps = stepsFor(flowType);
  const exited = status === OP_EXIT_FINAL || status === OP_EXIT_PAUSE || OP_RETIRED.includes(status);
  // Si está pospuesta se pinta el paso donde se quedó
  const ref = status === OP_EXIT_PAUSE ? pausedFrom : status;
  const byPhase = flowType === "importacion";
  const units = byPhase ? [...new Set(steps.map(s => s.fase))] : steps.map(s => s.value);
  const idxStep = steps.findIndex(s => s.value === ref);
  const curIdx = idxStep < 0 ? -1 : byPhase ? units.indexOf(steps[idxStep].fase) : idxStep;
  const last = steps[steps.length - 1].value;
  const finished = status === last;

  return (
    <div className="space-y-2">
      <div className={`flex items-center overflow-x-auto py-1 ${status === OP_EXIT_FINAL ? "opacity-50" : ""}`}>
        {units.map((u, i) => {
          const done = i < curIdx || (finished && i === units.length - 1);
          const cur = i === curIdx && !done;
          return (
            <React.Fragment key={u}>
              <div className="flex flex-shrink-0 flex-col items-center">
                <div className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold ${
                  done ? "border-primary bg-primary text-primary-foreground" : cur ? (exited ? "border-warning bg-warning/15 text-warning" : "border-primary bg-primary/15 text-primary") : "border-border bg-muted text-muted-foreground"}`}>
                  {done ? <Check size={11} /> : i + 1}
                </div>
                <span className={`mt-0.5 whitespace-nowrap text-[10px] font-medium ${cur ? (exited ? "text-warning" : "text-primary") : done ? "text-foreground" : "text-muted-foreground"}`}>{u}</span>
              </div>
              {i < units.length - 1 && <div className={`mx-1 mb-3.5 h-0.5 min-w-[14px] flex-1 rounded ${i < curIdx ? "bg-primary" : "bg-border"}`} />}
            </React.Fragment>
          );
        })}
      </div>
      {byPhase && idxStep >= 0 && !exited && <p className="text-xs text-muted-foreground">Paso actual: <strong className="text-foreground">{status}</strong> ({idxStep + 1} de {steps.length}){stepHint(status) ? <> · {stepHint(status)}</> : null}</p>}
      {!byPhase && idxStep >= 0 && !exited && stepHint(status) && <p className="text-xs text-muted-foreground">Ahora: {stepHint(status)}</p>}
      {status === OP_EXIT_PAUSE && (
        <p className="flex items-center gap-1.5 text-xs text-warning"><PauseCircle size={13} />Operación pospuesta{pausedFrom ? <> en «{pausedFrom}». Al reanudarla vuelve a ese paso.</> : "."}</p>
      )}
      {status === OP_EXIT_FINAL && <p className="flex items-center gap-1.5 text-xs text-destructive"><XCircle size={13} />Operación desestimada.</p>}
      {OP_RETIRED.includes(status) && (
        <p className="flex items-center gap-1.5 text-xs text-warning"><PauseCircle size={13} />«{status}» ya no es un paso de la operación (ahora es parte de la Oferta). Revísala y muévela al paso que corresponda.</p>
      )}
    </div>
  );
}
