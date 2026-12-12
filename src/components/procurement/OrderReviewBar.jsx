import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { FlaskConical, XCircle, CheckCircle2, Send, ShieldCheck, RefreshCw, History } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { availableOrderTransitions, setReviewDemo } from "@/lib/orderReviewStore";
import { ORDER_STATUS_CONFIG } from "@/utils/orderFlow";

const ROLE_LABEL = { comercial: "Comercial", analista: "IC", revisor: "M/E", admin: "Admin" };
const label = (s) => (s === "enviado_proveedor" ? "Enviado al proveedor" : ORDER_STATUS_CONFIG[s]?.label ?? s);

// Qué tiene que hacer cada uno en cada paso
const HINT = {
  borrador: "Ajusta las cantidades con «Editar» y, si cambias alguna, deja la nota del motivo en la columna «Comercial». Después envíalo a revisión de IC.",
  revision_ic: "IC revisa: escribe tu cantidad y la nota en la columna «IC» de las líneas que cambies. Las que dejes vacías se quedan con la del comercial.",
  revision_me: "M/E pone la cantidad final (última palabra) en la columna «M/E». Las que dejes vacías se quedan con la de IC o, si no hay, la del comercial.",
  aprobado: "Pedido aprobado: las cantidades ya no se cambian. El comercial solo puede enviarlo al proveedor (PDF o Excel) o cancelarlo.",
};

/**
 * Barra de revisión del pedido (modo de prueba): aviso del modo, motivo del último rechazo, qué toca hacer, botones del rol
 * y el historial. `onTransition(t, reason)` hace el cambio (lo resuelve el detalle del pedido).
 */
export default function OrderReviewBar({ status, role, review, demoOn, isAdmin, busy, onTransition }) {
  const [reject, setReject] = useState(null);   // transición de rechazo abierta
  const [reason, setReason] = useState("");
  const [showHist, setShowHist] = useState(false);

  if (!demoOn) {
    if (!isAdmin) return null;
    return (
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-border text-xs text-muted-foreground">
        <FlaskConical size={14} />
        Revisión del pedido por IC y M/E (reunión del 10-dic): aún no está en el servidor.
        <Button size="sm" variant="outline" className="h-7 text-xs ml-auto" onClick={() => setReviewDemo(true)}>Probarla en este navegador</Button>
      </div>
    );
  }

  const transitions = ["borrador", "revision_ic", "revision_me"].includes(status) ? availableOrderTransitions(status, role) : [];
  const hist = review?.history ?? [];
  const lastNote = hist.find(h => h.reason && h.to !== "borrador");
  const optional = !!reject && !reject.reason;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-warning/10 border border-warning/30 text-xs text-foreground">
        <FlaskConical size={14} className="text-warning" />
        <span><strong>Modo de prueba:</strong> la revisión se guarda solo en este navegador hasta que el servidor la tenga. Al aprobar M/E, la cantidad final sí se guarda en el pedido.</span>
        {isAdmin && <Button size="sm" variant="ghost" className="h-7 text-xs ml-auto" onClick={() => setReviewDemo(false)}>Apagar modo de prueba</Button>}
      </div>

      {status === "borrador" && review?.rejection && (
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 border border-destructive/30 text-xs text-foreground">
          <XCircle size={14} className="text-destructive mt-0.5 shrink-0" />
          <span>
            <strong>Rechazado por {ROLE_LABEL[review.rejection.role] ?? review.rejection.by}</strong> ({review.rejection.by}
            {review.rejection.when ? `, ${format(new Date(review.rejection.when), "dd MMM HH:mm", { locale: es })}` : ""}): {review.rejection.reason}
            <span className="block text-muted-foreground mt-0.5">Corrige lo que haga falta y vuelve a enviarlo a revisión de IC.</span>
          </span>
        </div>
      )}

      {lastNote && !(status === "borrador" && review?.rejection) && (
        <p className="px-3 py-2 rounded-md bg-muted/40 text-xs">
          <span className="text-muted-foreground">Última nota · {lastNote.who}{lastNote.when ? `, ${format(new Date(lastNote.when), "dd MMM HH:mm", { locale: es })}` : ""}:</span> {lastNote.reason}
        </p>
      )}

      {HINT[status] && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 rounded-lg bg-info/10 border border-info/30 text-xs text-foreground">
          <ShieldCheck size={14} className="text-info shrink-0" />
          <span className="flex-1 min-w-[200px]">{HINT[status]}</span>
          {transitions.map(t => (
            <Button key={t.to} size="sm" disabled={busy}
              variant={t.kind === "reject" ? "outline" : "default"}
              className={t.kind === "reject" ? "text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive" : ""}
              onClick={() => { setReason(""); setReject(t); }}>
              {busy ? <RefreshCw size={13} className="mr-1.5 animate-spin" />
                : t.kind === "reject" ? <XCircle size={13} className="mr-1.5" />
                : t.kind === "approve" ? <CheckCircle2 size={13} className="mr-1.5" /> : <Send size={13} className="mr-1.5" />}
              {t.label}
            </Button>
          ))}
        </div>
      )}

      {hist.length > 0 && (
        <div className="text-xs">
          <button className="flex items-center gap-1 text-muted-foreground hover:text-foreground" onClick={() => setShowHist(v => !v)}>
            <History size={12} /> {showHist ? "Ocultar" : "Ver"} historial de la revisión ({hist.length})
          </button>
          {showHist && (
            <ul className="mt-1.5 space-y-1 border-l-2 border-border pl-3">
              {hist.map((h, i) => (
                <li key={i}>
                  <span className="text-muted-foreground">{h.when ? format(new Date(h.when), "dd MMM HH:mm", { locale: es }) : ""} · {h.who}{h.role ? ` (${ROLE_LABEL[h.role] ?? h.role})` : ""}:</span>{" "}
                  {label(h.from)} → <strong>{label(h.to)}</strong>{h.reason ? ` — ${h.reason}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Dialog open={!!reject} onOpenChange={(o) => { if (!o && !busy) setReject(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{optional ? reject?.label : "Rechazar el pedido"}</DialogTitle>
            <DialogDescription>{optional
              ? "Nota para quien siga (opcional): alguna particularidad de tu decisión. Queda en el historial y se ve arriba del pedido."
              : "Escribe el motivo. El pedido vuelve al comercial en Borrador y verá este motivo."}</DialogDescription>
          </DialogHeader>
          <Textarea autoFocus rows={3} aria-label={optional ? "Nota" : "Motivo del rechazo"} value={reason} onChange={e => setReason(e.target.value)} placeholder={optional ? "Nota (opcional)…" : "Motivo…"} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setReject(null)}>Volver</Button>
            <Button size="sm" variant={optional ? "default" : "destructive"} disabled={busy || (!optional && reason.trim().length < 3)}
              onClick={async () => { await onTransition(reject, reason.trim() || null); setReject(null); }}>{optional ? "Confirmar" : "Rechazar"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
