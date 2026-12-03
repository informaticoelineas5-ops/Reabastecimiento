import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/use-toast";
import { createSupportRequest, listSupportRequests } from "@/api/supportClient";
import { PRIORIDADES, CLASIFICACIONES } from "@/data/solicitudes";
import { APP_VERSION } from "@/lib/version";
import { friendlyError } from "@/utils/apiErrors";

const COLORES = { gray: "Gris", red: "Rojo", orange: "Naranja", yellow: "Amarillo", green: "Verde", teal: "Turquesa", blue: "Azul", purple: "Morado" };
const EMPTY = { tipo: "error", title: "", description: "", priority: "medium", dueDate: "", labels: "", links: "", color: "none", subtasks: "" };

/** Ayuda emergente con las definiciones de una lista (clasificación o prioridad). */
function Definiciones({ titulo, items }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="inline-flex text-muted-foreground hover:text-foreground" aria-label={`Qué significa cada ${titulo}`}><Info size={13} /></button>
      </TooltipTrigger>
      <TooltipContent side="right" className="max-w-xs space-y-1.5 p-3 text-xs">
        {items.map(i => (
          <p key={i.value}><strong>{i.label}{i.objetivo ? ` (${i.objetivo})` : ""}:</strong> {i.ayuda}</p>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}

/** Opciones en fila; debajo, la definición de la elegida (la ayuda siempre a la vista, no solo al pasar el ratón). */
function Opciones({ value, onChange, items, name }) {
  const sel = items.find(i => i.value === value);
  return (
    <div className="space-y-1.5">
      <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-1.5">
        {items.map(i => (
          <button key={i.value} type="button" role="radio" aria-checked={value === i.value} onClick={() => onChange(i.value)}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${value === i.value ? "border-primary bg-primary/10 font-semibold text-primary" : "border-input hover:bg-muted"}`}>
            {i.label}{i.objetivo && <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">{i.objetivo}</span>}
          </button>
        ))}
      </div>
      {sel && <p className="text-xs text-muted-foreground">{sel.ayuda}</p>}
    </div>
  );
}

/**
 * Formulario único para crear una solicitud (botón «Errores y mejoras» de la cabecera y página Solicitudes).
 * `contexto`: { pantalla, ruta } de donde se abrió; se añade al final de la descripción junto con la versión.
 */
export default function SupportRequestDialog({ open, onClose, onCreated, contexto }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState(EMPTY);
  const [mas, setMas] = useState(false);
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));

  // Solo para avisar si el envío aún no llega al equipo (modo de ejemplo). Comparte caché con la página Solicitudes.
  const { data: lista } = useQuery({ queryKey: ["support-requests"], queryFn: listSupportRequests, enabled: open, staleTime: 60000 });

  const m = useMutation({
    mutationFn: () => {
      const pie = ["Enviada desde REAB v" + APP_VERSION, contexto?.pantalla && `Pantalla: ${contexto.pantalla}`, contexto?.ruta && `(${contexto.ruta})`].filter(Boolean).join(" · ");
      const extra = f.labels.split(",").map(s => s.trim()).filter(Boolean);
      return createSupportRequest({
        title: f.title.trim(),
        description: `${f.description.trim()}\n\n—\n${pie}`,
        priority: f.priority,
        ...(f.dueDate ? { dueDate: f.dueDate } : {}),
        labels: [f.tipo, ...extra.filter(l => l.toLowerCase() !== f.tipo)].slice(0, 5).map(s => s.slice(0, 30)),
        links: f.links.split("\n").map(s => s.trim()).filter(u => /^https?:\/\//i.test(u)).slice(0, 10).map(url => ({ url })),
        ...(f.color !== "none" ? { color: f.color } : {}),
        subtasks: f.subtasks.split("\n").map(s => s.trim()).filter(Boolean).slice(0, 50).map(title => ({ title })),
      });
    },
    onSuccess: (res) => {
      toast(res?.demo
        ? { title: "Guardada como ejemplo", description: "El servidor de solicitudes aún no está conectado: no llegó al equipo.", variant: "destructive" }
        : { title: "Solicitud enviada", description: "Puedes seguirla en Soporte › Solicitudes." });
      setF(EMPTY); setMas(false);
      qc.invalidateQueries({ queryKey: ["support-requests"] });
      onCreated?.(res?.data); onClose();
    },
    onError: (e) => toast({ title: "No se pudo enviar la solicitud", description: friendlyError(e), variant: "destructive" }),
  });
  const ok = f.title.trim() && f.description.trim();
  const placeholder = {
    error: "Qué hacías, qué esperabas que pasara y qué pasó. Si sale un mensaje de error, cópialo.",
    mejora: "Qué necesitas, para qué y cómo lo haces hoy.",
    acceso: "Qué necesitas ver o hacer y con qué usuario.",
    duda: "Qué intentas hacer y en qué paso te quedas.",
  }[f.tipo];

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !m.isPending) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle>Reportar un error o pedir una mejora</DialogTitle>
          <DialogDescription>
            Llega al equipo como solicitud{contexto?.pantalla ? <> con la pantalla <strong className="text-foreground">{contexto.pantalla}</strong> y la versión del sistema</> : " con la versión del sistema"}; no hace falta que salgas de aquí.
          </DialogDescription>
        </DialogHeader>

        {lista?.demo && (
          <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs">
            <strong>Modo de ejemplo:</strong> el servidor de solicitudes aún no está conectado, así que lo que envíes se guarda solo en este navegador y <strong>no llega al equipo</strong>.
          </p>
        )}

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-xs">Clasificación <Definiciones titulo="clasificación" items={CLASIFICACIONES} /></Label>
            <Opciones name="Clasificación" value={f.tipo} onChange={set("tipo")} items={CLASIFICACIONES} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="sr-title">Título ({f.title.length}/150)</Label>
            <Input id="sr-title" maxLength={150} value={f.title} onChange={e => set("title")(e.target.value)} className="h-9" placeholder="En una línea, qué pasa o qué necesitas" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="sr-desc">Descripción</Label>
            <Textarea id="sr-desc" rows={4} maxLength={48000} value={f.description} onChange={e => set("description")(e.target.value)} placeholder={placeholder} />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-xs">Prioridad y tiempo objetivo <Definiciones titulo="prioridad" items={PRIORIDADES} /></Label>
            <Opciones name="Prioridad" value={f.priority} onChange={set("priority")} items={PRIORIDADES} />
          </div>

          <button type="button" onClick={() => setMas(v => !v)} className="inline-flex items-center gap-1 text-xs text-primary hover:underline" aria-expanded={mas}>
            <ChevronDown size={13} className={`transition-transform ${mas ? "rotate-180" : ""}`} />Más opciones (fecha, etiquetas, enlaces, subtareas)
          </button>
          {mas && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs">Fecha que pides (opcional)</Label><Input type="date" value={f.dueDate} onChange={e => set("dueDate")(e.target.value)} className="h-9" /></div>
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
              <div className="space-y-1"><Label className="text-xs">Otras etiquetas (por coma, máx. 4)</Label><Input value={f.labels} onChange={e => set("labels")(e.target.value)} className="h-9" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs">Subtareas (una por línea, máx. 50)</Label><Textarea rows={2} value={f.subtasks} onChange={e => set("subtasks")(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Enlaces (uno por línea, http/https)</Label><Textarea rows={2} value={f.links} onChange={e => set("links")(e.target.value)} /></div>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={m.isPending}>Cancelar</Button>
          <Button size="sm" disabled={!ok || m.isPending} onClick={() => m.mutate()}>{m.isPending ? "Enviando…" : "Enviar solicitud"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
