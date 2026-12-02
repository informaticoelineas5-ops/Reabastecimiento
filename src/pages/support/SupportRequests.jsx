import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy, Plus, Send, Inbox, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import DemoBanner from "@/components/operations/DemoBanner";
import { listSupportRequests, getSupportRequest, createSupportRequest, sendSupportMessage } from "@/api/supportClient";

const ESTADO = {
  received:    { label: "Recibida",   cls: "bg-muted text-muted-foreground", icon: Inbox },
  in_progress: { label: "En progreso", cls: "bg-info/10 text-info", icon: Loader2 },
  completed:   { label: "Completada", cls: "bg-success/10 text-success", icon: CheckCircle2 },
};
const PRIORIDAD = { high: "Alta", medium: "Media", low: "Baja" };
const COLORES = { gray: "Gris", red: "Rojo", orange: "Naranja", yellow: "Amarillo", green: "Verde", teal: "Turquesa", blue: "Azul", purple: "Morado" };
const fmt = (d) => d ? new Date(d).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

function EstadoBadge({ s }) {
  const e = ESTADO[s] ?? ESTADO.received; const I = e.icon;
  return <Badge variant="outline" className={`gap-1 border-0 ${e.cls}`}><I size={11} />{e.label}</Badge>;
}

function NewRequestDialog({ open, onClose, onCreated }) {
  const { toast } = useToast();
  const empty = { title: "", description: "", priority: "medium", dueDate: "", labels: "", links: "", color: "none", subtasks: "" };
  const [f, setF] = useState(empty);
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));
  const m = useMutation({
    mutationFn: () => createSupportRequest({
      title: f.title.trim(), description: f.description.trim(), priority: f.priority,
      ...(f.dueDate ? { dueDate: f.dueDate } : {}),
      labels: f.labels.split(",").map(s => s.trim()).filter(Boolean).slice(0, 5).map(s => s.slice(0, 30)),
      links: f.links.split("\n").map(s => s.trim()).filter(u => /^https?:\/\//i.test(u)).slice(0, 10).map(url => ({ url })),
      ...(f.color !== "none" ? { color: f.color } : {}),
      subtasks: f.subtasks.split("\n").map(s => s.trim()).filter(Boolean).slice(0, 50).map(title => ({ title })),
    }),
    onSuccess: () => { toast({ title: "Solicitud enviada" }); setF(empty); onCreated?.(); onClose(); },
    onError: (e) => toast({ title: "No se pudo enviar", description: e?.message, variant: "destructive" }),
  });
  const ok = f.title.trim() && f.description.trim();
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle>Nueva solicitud</DialogTitle>
          <DialogDescription>Llega sin asignar al tablero del equipo; ellos la toman desde ahí.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <div className="space-y-1"><Label className="text-xs">Título ({f.title.length}/150)</Label><Input maxLength={150} value={f.title} onChange={e => set("title")(e.target.value)} className="h-9" /></div>
          <div className="space-y-1"><Label className="text-xs">Descripción</Label><Textarea rows={4} maxLength={50000} value={f.description} onChange={e => set("description")(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs">Prioridad</Label>
              <Select value={f.priority} onValueChange={set("priority")}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(PRIORIDAD).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label className="text-xs">Fecha que pides (opcional)</Label><Input type="date" value={f.dueDate} onChange={e => set("dueDate")(e.target.value)} className="h-9" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><Label className="text-xs">Etiquetas (por coma, máx. 5)</Label><Input value={f.labels} onChange={e => set("labels")(e.target.value)} className="h-9" /></div>
          <div className="space-y-1"><Label className="text-xs">Color de la tarjeta (opcional)</Label>
            <Select value={f.color} onValueChange={set("color")}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin color</SelectItem>
                {Object.entries(COLORES).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs">Subtareas (una por línea, máx. 50)</Label><Textarea rows={2} value={f.subtasks} onChange={e => set("subtasks")(e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">Enlaces (uno por línea, http/https)</Label><Textarea rows={2} value={f.links} onChange={e => set("links")(e.target.value)} /></div>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={m.isPending}>Cancelar</Button>
          <Button size="sm" disabled={!ok || m.isPending} onClick={() => m.mutate()}>{m.isPending ? "Enviando…" : "Enviar solicitud"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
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
    onError: (e) => toast({ title: "No se pudo enviar el mensaje", description: e?.message, variant: "destructive" }),   // se reintenta con el mismo msgId
  });
  return (
    <Sheet open={!!id} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="flex w-full flex-col gap-3 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="pr-6">{r?.title ?? "Solicitud"}</SheetTitle>
          <SheetDescription>{r ? <span className="flex flex-wrap items-center gap-2"><EstadoBadge s={r.status} /><span>Prioridad {PRIORIDAD[r.priority] ?? r.priority}</span>{r.column && <span>· {r.column}</span>}</span> : "Cargando…"}</SheetDescription>
        </SheetHeader>
        {isLoading || !r ? <Skeleton className="h-40" /> : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 text-xs">{r.description}</div>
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
          <h1 className="text-xl font-bold">Solicitudes al equipo</h1>
          <p className="text-xs text-muted-foreground">Soporte, cambios y accesos: pide el trabajo y conversa con el equipo</p>
        </div>
        <Button size="sm" onClick={() => setNewOpen(true)}><Plus size={14} className="mr-1" />Nueva solicitud</Button>
      </div>

      {data?.demo && (data.demoReason === "forbidden" ? (
        <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs">
          <strong>Datos de ejemplo: tu usuario no tiene permiso.</strong> El sistema de tareas solo deja crear y consultar solicitudes al administrador de «api-reab» (respondió 403).
          Lo que envíes aquí <strong>no llega al equipo</strong>. Para que lo usen todos los roles, el backend de REAB debe publicar el intermediario <code>/support-requests</code>.
        </div>
      ) : <DemoBanner what="El envío de solicitudes al equipo" />)}

      <Card className="overflow-hidden p-0">
        {isLoading ? <div className="space-y-2 p-4">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground"><Inbox size={22} className="mx-auto mb-2 opacity-60" />Todavía no has enviado solicitudes.</div>
        ) : (
          <ul className="divide-y">
            {rows.map(r => (
              <li key={r.id}>
                <button type="button" onClick={() => setOpenId(r.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{r.title}</div>
                    <div className="text-[11px] text-muted-foreground">Enviada {fmt(r.createdAt)} · Prioridad {PRIORIDAD[r.priority] ?? r.priority}{r.assignees?.length ? ` · ${r.assignees.join(", ")}` : ""}</div>
                  </div>
                  <EstadoBadge s={r.status} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <NewRequestDialog open={newOpen} onClose={() => setNewOpen(false)} onCreated={() => qc.invalidateQueries({ queryKey: ["support-requests"] })} />
      <RequestSheet id={openId} onClose={() => { setOpenId(null); qc.invalidateQueries({ queryKey: ["support-requests"] }); }} />
    </div>
  );
}
