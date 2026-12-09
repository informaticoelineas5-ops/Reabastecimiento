import React, { useState } from "react";
import { ArrowRight, PauseCircle, PlayCircle, XCircle, Undo2, AlertTriangle, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { containerStage, CONTAINER_STAGES } from "@/utils/containerFlow";
import { isFinalStep, nextSteps, prevStep, stepsFor, missingFieldsFor, fieldHelp, stepHint, OP_EXIT_FINAL, OP_EXIT_PAUSE, OP_RETIRED } from "@/utils/operationFlow";

/**
 * Acciones de estado de la operación (contrato §4.1): avanzar al paso siguiente (o saltar uno opcional), posponer,
 * desestimar, reanudar y —solo admin— retroceder. Las salidas y el retroceso piden motivo.
 * `onTransition(to, reason)` hace el cambio. `serverMissing`: campos que faltan según el servidor, si los envía.
 */
// Pasos que avanzan solos con los contenedores: qué fecha del contenedor los hace avanzar
const AUTO_NEXT = {
  "Pago Importadora":       { to: "Liberación Importadora", field: "Liberado por la importadora", needArrival: true },
  "Liberación Importadora": { to: "Extracción", field: "Extraído de Mariel", note: "Si alguno cae en canal rojo, márcalo en su contenedor: la operación pasará antes por «Canal Rojo»." },
  "Canal Rojo":             { to: "Extracción", field: "Extraído de Mariel" },
  "Extracción":             { to: "Recibido almacén", field: "Recibido en almacén" },
};

export default function OperationTransitionBar({ op, canManage, isAdmin, busy, onTransition, computedSteps = [], containers = [] }) {
  const [ask, setAsk] = useState(null);   // { to, title, desc }
  const [reason, setReason] = useState("");
  const [need, setNeed] = useState(null);   // { to, fields }: qué falta para avanzar (aviso amable)
  if (!canManage) return null;

  const st = op.status;
  const paused = st === OP_EXIT_PAUSE;
  const discarded = st === OP_EXIT_FINAL;
  const retired = OP_RETIRED.includes(st);
  const finished = isFinalStep(op);   // recibida: ya no se pospone ni se desestima
  // Los pasos que se calculan con los contenedores no se avanzan a mano
  // El paso normal va primero (botón azul); el opcional (Canal Rojo, Parcial) queda como alternativa «si toca»
  const nexts = (paused || discarded || retired ? [] : nextSteps(op).filter(s => !computedSteps.includes(s.value)))
    .sort((a, b) => (a.optional ? 1 : 0) - (b.optional ? 1 : 0));
  const auto = !paused && !discarded && !retired && nextSteps(op).some(s => computedSteps.includes(s.value));
  const back = !paused && !discarded && !retired ? prevStep(op) : null;
  const resumeTo = paused ? (op.paused_from_status || stepsFor(op.flow_type)[0].value) : retired ? stepsFor(op.flow_type)[0].value : null;
  const serverMissing = Array.isArray(op.missing_fields_next_step) ? op.missing_fields_next_step : null;

  const open = (to, title, desc) => { setReason(""); setAsk({ to, title, desc }); };
  const confirm = async () => { const ok = await onTransition(ask.to, reason.trim()); if (ok !== false) setAsk(null); };
  // Avanzar: si ya se sabe que falta algo, se explica sin llamar al servidor; si el servidor lo rechaza por datos, igual.
  const advance = async (to, falta) => {
    if (falta.length) { setNeed({ to, fields: falta }); return; }
    const r = await onTransition(to, null);
    if (r && typeof r === "object" && r.missing) setNeed({ to, fields: r.missing });
  };
  const goTo = (target) => {
    setNeed(null);
    const el = target && document.getElementById(target);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("ring-2", "ring-primary"); setTimeout(() => el.classList.remove("ring-2", "ring-primary"), 1800); }
  };
  const nextFalta = nexts[0] ? (serverMissing ?? missingFieldsFor(op, nexts[0].value)) : [];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {nexts.map((s, i) => {
        const falta = serverMissing && i === 0 ? serverMissing : missingFieldsFor(op, s.value);
        return (
          <Button key={s.value} size="sm" variant={i === 0 ? "default" : "outline"} disabled={busy}
            title={stepHint(s.value) ?? undefined}
            onClick={() => advance(s.value, falta)}>
            <ArrowRight size={13} className="mr-1.5" />{i === 0 ? `Avanzar a: ${s.value}` : s.optional ? `Si toca: ${s.value}` : `Saltar a: ${s.value}`}
          </Button>
        );
      })}
      {nexts[0] && stepHint(nexts[0].value) && !nextFalta.length && <span className="text-xs text-muted-foreground">Siguiente: {stepHint(nexts[0].value).toLowerCase()}</span>}
      {nextFalta.length > 0 && (
        <button type="button" onClick={() => setNeed({ to: nexts[0].value, fields: nextFalta })} className="flex items-center gap-1 text-xs text-warning hover:underline">
          <AlertTriangle size={13} />Antes de avanzar: {nextFalta.map(f => fieldHelp(f).label.toLowerCase()).join(", ")}
        </button>
      )}
      {auto && !nexts.length && (() => {
        const nx = AUTO_NEXT[st];
        if (!nx) return <span className="text-xs text-muted-foreground">Este paso avanza solo con las fechas de cada contenedor (abajo).</span>;
        const target = CONTAINER_STAGES.indexOf(nx.to);
        const faltan = containers.filter(c => CONTAINER_STAGES.indexOf(c.stage ?? containerStage(c)) < target);
        const sinArribo = nx.needArrival ? faltan.filter(c => !c.actual_arrival_date) : [];
        const ir = () => document.getElementById("op-contenedores")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return (
          <div className="flex-1 basis-full rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs sm:basis-auto">
            <p className="text-sm font-semibold text-foreground">Siguiente: «{nx.to}» <span className="font-normal text-muted-foreground">· avanza solo, sin botón</span></p>
            <p className="text-muted-foreground">
              Pasará cuando <strong className="text-foreground">todos</strong> los contenedores tengan «{nx.field}» (edítalos con el lápiz).
              {faltan.length > 0 && <> Faltan: <span className="font-mono text-foreground">{faltan.map(c => c.container_number).join(", ")}</span>.</>}
              {sinArribo.length > 0 && <> Antes, ponles su «Arribo real».</>}
            </p>
            {nx.note && <p className="text-muted-foreground">{nx.note}</p>}
            <button type="button" onClick={ir} className="mt-0.5 font-medium text-primary hover:underline">Ir a los contenedores →</button>
          </div>
        );
      })()}
      {resumeTo && (
        <Button size="sm" disabled={busy} onClick={() => onTransition(resumeTo, null)}>
          <PlayCircle size={13} className="mr-1.5" />{paused ? `Reanudar (vuelve a «${resumeTo}»)` : `Mover a «${resumeTo}»`}
        </Button>
      )}
      {!discarded && !paused && !finished && (
        <Button size="sm" variant="outline" disabled={busy} title="Detener la operación por un tiempo (p. ej. el proveedor paró la producción o falta el dinero). Al reanudarla vuelve a este mismo paso." onClick={() => open(OP_EXIT_PAUSE, "Posponer operación", "Queda en pausa y, al reanudarla, vuelve al paso en que estaba.")}>
          <PauseCircle size={13} className="mr-1.5" />Posponer
        </Button>
      )}
      {!discarded && !finished && (
        <Button size="sm" variant="outline" disabled={busy} className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          title="Cancelar la compra para siempre (p. ej. el proveedor no puede cumplir). La operación se cierra y ya no avanza." onClick={() => open(OP_EXIT_FINAL, "Desestimar operación", "La operación se cierra y ya no avanza.")}>
          <XCircle size={13} className="mr-1.5" />Desestimar
        </Button>
      )}
      {finished && <span className="text-xs text-success">Operación terminada: la mercancía está en el almacén. Solo queda cerrar pagos y documentos si falta algo.</span>}
      {isAdmin && back && (
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => open(back.value, `Retroceder a «${back.value}»`, "Solo el administrador puede retroceder un paso. Queda en el historial.")}>
          <Undo2 size={13} className="mr-1.5" />Retroceder
        </Button>
      )}

      <Dialog open={!!need} onOpenChange={(o) => { if (!o) setNeed(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ClipboardCheck size={18} className="text-primary" />Casi listo para pasar a «{need?.to}»</DialogTitle>
            <DialogDescription>Antes de avanzar hace falta completar {need?.fields.length === 1 ? "esto" : "estas cosas"}:</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2">
            {need?.fields.map(f => { const h = fieldHelp(f); return (
              <li key={f} className="rounded-lg border bg-muted/30 px-3 py-2">
                <p className="text-sm font-semibold">{h.label}</p>
                <p className="text-xs text-muted-foreground">{h.how}</p>
                {h.target && <button type="button" onClick={() => goTo(h.target)} className="mt-1 text-xs font-medium text-primary hover:underline">Ir ahí →</button>}
              </li>
            ); })}
          </ul>
          <p className="text-xs text-muted-foreground">Cuando lo tengas, vuelve a pulsar «Avanzar».</p>
          <div className="flex justify-end"><Button size="sm" onClick={() => setNeed(null)}>Entendido</Button></div>
        </DialogContent>
      </Dialog>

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
