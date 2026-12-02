import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, ArrowRight, RotateCcw, FlaskConical } from "lucide-react";

// Vista previa (simulada, no guarda nada) del flujo nuevo aprobado por el cliente:
// 6 estados principales; Revisión y En tránsito tienen subetapas.

const STAGES = [
  { key: "borrador",   label: "Borrador" },
  { key: "revision",   label: "Revisión" },
  { key: "confirmado", label: "Confirmado" },
  { key: "pagado",     label: "Pagado" },
  { key: "transito",   label: "En tránsito" },
  { key: "recibido",   label: "Recibido" },
];

// Secuencia plana de pasos; `by` = quién puede avanzar DESDE ese paso (admin siempre puede).
const STEPS = [
  { stage: "borrador",   label: "Borrador",                                    by: ["comercial"] },
  { stage: "revision",   sub: "Revisión de IC",                                by: ["analista", "revisor"] },
  { stage: "revision",   sub: "Revisión del revisor",                          by: ["revisor"] },
  { stage: "revision",   sub: "Aprobado",                                      by: ["comercial"] },
  { stage: "revision",   sub: "Enviado al proveedor / corregido al comercial", by: ["comercial"] },
  { stage: "confirmado", label: "Confirmado",                                  by: ["comercial"] },
  { stage: "pagado",     label: "Pagado",                                      by: ["comercial"] },
  { stage: "transito",   sub: "Salió de origen",                               by: ["comercial"] },
  { stage: "transito",   sub: "En camino",                                     by: ["comercial"] },
  { stage: "transito",   sub: "Llegó a destino",                               by: ["comercial"] },
  { stage: "transito",   sub: "Liberado de aduana",                            by: ["comercial"] },
  { stage: "recibido",   label: "Recibido",                                    by: [] },
];

const ROLES = [
  { key: "comercial", label: "Comercial" },
  { key: "analista",  label: "Analista" },
  { key: "revisor",   label: "Revisor" },
  { key: "admin",     label: "Admin" },
];

const stageLabel = (key) => STAGES.find(s => s.key === key)?.label ?? key;
const stepName   = (s) => s.sub ?? s.label;

export default function OrderStageTrackerPreview() {
  const [idx, setIdx]   = useState(1);
  const [role, setRole] = useState("comercial");

  const cur       = STEPS[idx];
  const next      = STEPS[idx + 1];
  const stageIdx  = STAGES.findIndex(s => s.key === cur.stage);
  const subs      = STEPS.filter(s => s.stage === cur.stage && s.sub);
  const canAdvance = !!next && (role === "admin" || cur.by.includes(role));
  const nextOwner  = cur.by.map(r => ROLES.find(x => x.key === r)?.label).filter(Boolean).join(" / ");

  return (
    <Card className="p-4 border-dashed border-primary/40 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <FlaskConical size={14} className="text-primary" />
          Vista previa del flujo nuevo
          <Badge variant="outline" className="text-[10px]">simulada · no guarda nada</Badge>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Ver como:</span>
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="w-[130px] h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{ROLES.map(r => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="sm" variant="ghost" onClick={() => setIdx(1)} title="Reiniciar">
            <RotateCcw size={13} />
          </Button>
        </div>
      </div>

      {/* Etiqueta tal como saldría en el encabezado y en la lista de pedidos */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground">Etiqueta:</span>
        <Badge className="text-[10px] border bg-info/15 text-info border-info/25">
          {stageLabel(cur.stage)}{cur.sub ? ` · ${cur.sub}` : ""}
        </Badge>
      </div>

      {/* Stepper principal (6 pasos) */}
      <div className="flex items-center gap-0 overflow-x-auto py-1">
        {STAGES.map((st, i) => {
          const isDone = i < stageIdx;
          const isCur  = i === stageIdx;
          return (
            <React.Fragment key={st.key}>
              <div className="flex flex-col items-center flex-shrink-0">
                <div className={`h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold border-2 ${
                  isDone ? "bg-primary border-primary text-white" :
                  isCur  ? "bg-primary/15 border-primary text-primary" :
                           "bg-muted border-border text-muted-foreground"
                }`}>
                  {isDone ? <Check size={10} /> : i + 1}
                </div>
                <span className={`text-[9px] mt-0.5 whitespace-nowrap font-medium ${isCur ? "text-primary" : isDone ? "text-foreground" : "text-muted-foreground"}`}>
                  {st.label}
                </span>
              </div>
              {i < STAGES.length - 1 && (
                <div className={`h-0.5 flex-1 min-w-[16px] mx-1 mb-3.5 rounded ${isDone ? "bg-primary" : "bg-border"}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Subetapas del estado actual (solo Revisión y En tránsito) */}
      {subs.length > 0 && (
        <div className="rounded-lg bg-muted/40 border px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold mb-2">
            Subetapas de {stageLabel(cur.stage)}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            {subs.map((s, i) => {
              const sIdx   = STEPS.indexOf(s);
              const isDone = sIdx < idx;
              const isCur  = sIdx === idx;
              return (
                <React.Fragment key={s.sub}>
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    isDone ? "bg-primary/10 border-primary/30 text-foreground" :
                    isCur  ? "bg-primary text-primary-foreground border-primary" :
                             "bg-background border-border text-muted-foreground"
                  }`}>
                    {isDone ? <Check size={10} /> : <span className="text-[10px] opacity-70">{i + 1}</span>}
                    {s.sub}
                  </span>
                  {i < subs.length - 1 && <ArrowRight size={11} className="text-muted-foreground" />}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Botón de avance */}
      <div className="flex items-center gap-3 flex-wrap">
        {next ? (
          <>
            <Button size="sm" disabled={!canAdvance} onClick={() => setIdx(idx + 1)}>
              <ArrowRight size={13} className="mr-1.5" />
              Avanzar a: {stepName(next)}
            </Button>
            {!canAdvance && (
              <span className="text-xs text-muted-foreground">
                Este paso lo avanza: {nextOwner || "—"}
              </span>
            )}
            {idx > 1 && (
              <Button size="sm" variant="ghost" className="text-xs" onClick={() => setIdx(idx - 1)}>
                Retroceder un paso
              </Button>
            )}
          </>
        ) : (
          <span className="text-xs text-muted-foreground">Pedido recibido: fin del flujo.</span>
        )}
      </div>
    </Card>
  );
}
