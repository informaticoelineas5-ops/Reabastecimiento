import React, { useState } from "react";
import { ArrowRight, PauseCircle, PlayCircle, XCircle, Undo2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { nextSteps, prevStep, stepsFor, missingFieldsFor, OP_EXIT_FINAL, OP_EXIT_PAUSE, OP_RETIRED } from "@/utils/operationFlow";

/**
 * Acciones de estado de la operación (contrato §4.1): avanzar al paso siguiente (o saltar uno opcional), posponer,
 * desestimar, reanudar y —solo admin— retroceder. Las salidas y el retroceso piden motivo.
 * `onTransition(to, reason)` hace el cambio. `serverMissing`: campos que faltan según el servidor, si los envía.
 */
export default function OperationTransitionBar({ op, canManage, isAdmin, busy, onTransition, computedSteps = [] }) {
  const [ask, setAsk] = useState(null);   // { to, title, desc }
  const [reason, setReason] = useState("");
  if (!canManage) return null;

  const st = op.status;
  const paused = st === OP_EXIT_PAUSE;
  const discarded = st === OP_EXIT_FINAL;
  const retired = OP_RETIRED.includes(st);
  // Los pasos que se calculan con los contenedores no se avanzan a mano
  const nexts = paused || discarded || retired ? [] : nextSteps(op).filter(s => !computedSteps.includes(s.value));
  const auto = !paused && !discarded && !retired && nextSteps(op).some(s => computedSteps.includes(s.value));
  const back = !paused && !discarded && !retired ? prevStep(op) : null;
  const resumeTo = paused ? (op.paused_from_status || stepsFor(op.flow_type)[0].value) : retired ? stepsFor(op.flow_type)[0].value : null;
  const serverMissing = Array.isArray(op.missing_fields_next_step) ? op.missing_fields_next_step : null;

  const open = (to, title, desc) => { setReason(""); setAsk({ to, title, desc }); };
  const confirm = async () => { const ok = await onTransition(ask.to, reason.trim()); if (ok !== false) setAsk(null); };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {nexts.map((s, i) => {
        const falta = serverMissing && i === 0 ? serverMissing : missingFieldsFor(op, s.value);
        return (
          <Button key={s.value} size="sm" variant={i === 0 ? "default" : "outline"} disabled={busy}
            title={falta.length ? `Falta: ${falta.join(", ")}` : undefined}
            onClick={() => onTransition(s.value, null)}>
            <ArrowRight size={13} className="mr-1.5" />{i === 0 ? `Avanzar a: ${s.value}` : `Saltar a: ${s.value}`}
          </Button>
        );
      })}
      {nexts[0] && (serverMissing ?? missingFieldsFor(op, nexts[0].value)).length > 0 && (
        <span className="flex items-center gap-1 text-xs text-warning"><AlertTriangle size={13} />Para avanzar falta: {(serverMissing ?? missingFieldsFor(op, nexts[0].value)).join(", ")}</span>
      )}
      {auto && !nexts.length && (
        <span className="text-xs text-muted-foreground">Liberación, canal rojo, extracción y recepción avanzan solos con las fechas de cada contenedor (abajo).</span>
      )}
      {resumeTo && (
        <Button size="sm" disabled={busy} onClick={() => onTransition(resumeTo, null)}>
          <PlayCircle size={13} className="mr-1.5" />{paused ? `Reanudar (vuelve a «${resumeTo}»)` : `Mover a «${resumeTo}»`}
        </Button>
      )}
      {!discarded && !paused && (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => open(OP_EXIT_PAUSE, "Posponer operación", "Queda en pausa y, al reanudarla, vuelve al paso en que estaba.")}>
          <PauseCircle size={13} className="mr-1.5" />Posponer
        </Button>
      )}
      {!discarded && (
        <Button size="sm" variant="outline" disabled={busy} className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => open(OP_EXIT_FINAL, "Desestimar operación", "La operación se cierra y ya no avanza.")}>
          <XCircle size={13} className="mr-1.5" />Desestimar
        </Button>
      )}
      {isAdmin && back && (
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => open(back.value, `Retroceder a «${back.value}»`, "Solo el administrador puede retroceder un paso. Queda en el historial.")}>
          <Undo2 size={13} className="mr-1.5" />Retroceder
        </Button>
      )}

      <Dialog open={!!ask} onOpenChange={(o) => { if (!o && !busy) setAsk(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{ask?.title}</DialogTitle>
            <DialogDescription>{ask?.desc} Escribe el motivo.</DialogDescription>
          </DialogHeader>
          <Textarea autoFocus rows={3} aria-label="Motivo" value={reason} onChange={e => setReason(e.target.value)} placeholder="Motivo…" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setAsk(null)}>Volver</Button>
            <Button size="sm" disabled={busy || reason.trim().length < 3} onClick={confirm}>Confirmar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
