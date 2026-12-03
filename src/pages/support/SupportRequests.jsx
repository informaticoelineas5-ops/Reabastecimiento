import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy, Plus, Send, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/use-toast";
import DemoBanner from "@/components/operations/DemoBanner";
import SupportRequestDialog from "@/components/support/SupportRequestDialog";
import { listSupportRequests, getSupportRequest, sendSupportMessage } from "@/api/supportClient";
import { ESTADOS, estadoDe, prioridadLabel, clasificacionDe } from "@/data/solicitudes";
import { friendlyError } from "@/utils/apiErrors";

const fmt = (d) => d ? new Date(d).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

/** Estado con el nombre del estándar; al pasar el ratón explica qué significa. */
function EstadoBadge({ r }) {
  const e = ESTADOS[estadoDe(r)]; const I = e.icon;
  return <Badge variant="outline" title={e.ayuda} className={`shrink-0 gap-1 border-0 ${e.cls}`}><I size={11} />{e.label}</Badge>;
}

function RequestSheet({ id, onClose }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [msgId, setMsgId] = useState(() => crypto?.randomUUID?.() ?? String(Date.now()));
  const { data, isLoading } = useQuery({
    queryKey: ["support-request", id], queryFn: () => getSupportRequest(id), enabled: !!id,
    refetchInterval: 30000,   // sin webhook en el navegador: se consulta el estado cada 30 s con la ventana abierta
  });
  const r = data?.data;
  const send = useMutation({
    mutationFn: () => sendSupportMessage(id, text.trim(), msgId),
    onSuccess: () => { setText(""); setMsgId(crypto?.randomUUID?.() ?? String(Date.now())); qc.invalidateQueries({ queryKey: ["support-request", id] }); },
    onError: (e) => toast({ title: "No se pudo enviar el mensaje", description: friendlyError(e), variant: "destructive" }),   // se reintenta con el mismo msgId
  });
  return (
    <Sheet open={!!id} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="flex w-full flex-col gap-3 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="pr-6">{r?.title ?? "Solicitud"}</SheetTitle>
          <SheetDescription>{r ? <span className="flex flex-wrap items-center gap-2"><EstadoBadge r={r} /><span>Prioridad {prioridadLabel(r.priority)}</span>{r.column && <span>· {r.column}</span>}</span> : "Cargando…"}</SheetDescription>
        </SheetHeader>
        {isLoading || !r ? <Skeleton className="h-40" /> : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 text-xs">{r.description}</div>
            {ESTADOS[estadoDe(r)].pausa && <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs">{ESTADOS.en_espera.ayuda}</p>}
            <div className="text-[11px] text-muted-foreground">
              {r.assignees?.length ? `Asignada a ${r.assignees.join(", ")}` : "Sin asignar todavía"}
              {r.subtasksTotal ? ` · Subtareas ${r.subtasksDone}/${r.subtasksTotal}` : ""}{r.dueDate ? ` · Para el ${r.dueDate}` : ""}
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-lg border p-3">
              {(r.messages ?? []).length === 0 && <p className="text-center text-xs text-muted-foreground">Aún no hay mensajes.</p>}
              {(r.messages ?? []).map(m => (
                <div key={m.id} className={`flex ${m.direction === "inbound" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-lg px-3 py-2 text-xs ${m.direction === "inbound" ? "bg-primary/10" : "bg-muted"}`}>
                    <div className="mb-0.5 text-[10px] text-muted-foreground">{m.direction === "inbound" ? "Tú" : m.author} · {fmt(m.createdAt)}</div>
                    <div className="whitespace-pre-wrap">{m.body}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-end gap-2">
              <Textarea rows={2} maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder="Escribe al equipo…" className="text-sm" />
              <Button size="icon" disabled={!text.trim() || send.isPending} onClick={() => send.mutate()} aria-label="Enviar mensaje"><Send size={15} /></Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Solicitudes de trabajo al equipo de Elineas (soporte, cambios, accesos…). Todo pasa por el backend de REAB. */
export default function SupportRequests() {
  const qc = useQueryClient();
  const [newOpen, setNewOpen] = useState(false);
  const [openId, setOpenId] = useState(null);
  const { data, isLoading } = useQuery({ queryKey: ["support-requests"], queryFn: listSupportRequests, refetchInterval: 60000 });
  const rows = data?.rows ?? [];

  return (
    <div className="mx-auto max-w-[1000px] space-y-4 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10"><LifeBuoy size={18} className="text-primary" /></div>
        <div className="flex-1">
          <h1 className="text-xl font-bold">Solicitudes</h1>
          <p className="text-xs text-muted-foreground">Errores, mejoras, accesos y dudas: envíalos al equipo y sigue cómo van. También puedes enviarlos desde cualquier pantalla con «Errores y mejoras», arriba a la derecha.</p>
        </div>
        <Button size="sm" onClick={() => setNewOpen(true)}><Plus size={14} className="mr-1" />Nueva solicitud</Button>
      </div>

      {data?.demo && (data.demoReason === "forbidden" ? (
        <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs">
          <strong>Datos de ejemplo: tu usuario no tiene permiso.</strong> El sistema de tareas solo deja crear y consultar solicitudes al administrador de «api-reab» (respondió 403).
          Lo que envíes aquí <strong>no llega al equipo</strong>. Para que lo usen todos los roles, el backend de REAB debe publicar el intermediario <code>/support-requests</code>.
        </div>
      ) : <DemoBanner what="El envío de solicitudes al equipo" />)}

      <details className="rounded-lg border border-border bg-card px-3 py-2 text-xs">
        <summary className="cursor-pointer select-none text-muted-foreground hover:text-foreground">Qué significa cada estado</summary>
        <dl className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-[auto_1fr]">
          {Object.values(ESTADOS).map(e => <React.Fragment key={e.label}><dt className="font-semibold">{e.label}</dt><dd className="text-muted-foreground">{e.ayuda}</dd></React.Fragment>)}
        </dl>
      </details>

      <Card className="overflow-hidden p-0">
        {isLoading ? <div className="space-y-2 p-4">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground"><Inbox size={22} className="mx-auto mb-2 opacity-60" />Todavía no has enviado solicitudes.</div>
        ) : (
          <ul className="divide-y">
            {rows.map(r => (
              <li key={r.id}>
                <button type="button" onClick={() => setOpenId(r.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="truncate text-sm font-medium">{r.title}</span>{clasificacionDe(r) && <span className="shrink-0 rounded border border-border px-1.5 text-[10px] text-muted-foreground">{clasificacionDe(r).label}</span>}</div>
                    <div className="text-[11px] text-muted-foreground">Enviada {fmt(r.createdAt)} · Prioridad {prioridadLabel(r.priority)}{r.assignees?.length ? ` · ${r.assignees.join(", ")}` : ""}</div>
                  </div>
                  <EstadoBadge r={r} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <SupportRequestDialog open={newOpen} onClose={() => setNewOpen(false)} contexto={{ pantalla: "Solicitudes" }} />
      <RequestSheet id={openId} onClose={() => { setOpenId(null); qc.invalidateQueries({ queryKey: ["support-requests"] }); }} />
    </div>
  );
}
