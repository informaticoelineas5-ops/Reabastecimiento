import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { AlertOctagon, Plus, Trash2, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import CreditFromOperationDialog from "@/components/procurement/CreditFromOperationDialog";
import { listIncidents, createIncident, deleteIncident, INCIDENT_TYPES, incidentTypeLabel, incidentExample } from "@/api/incidentsClient";

// Tipos de incidencia que pueden acabar en un crédito a favor del proveedor.
const CREDIT_TYPES = new Set(["cantidad", "calidad"]);
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d) => { try { return format(parseISO(String(d).slice(0, 10)), "d MMM yyyy", { locale: es }); } catch { return d || "—"; } };

/** Incidencias de la operación (calidad, cantidad, retraso, documentos…). Cuentan para clasificar al proveedor. */
export default function IncidentsPanel({ op, canEdit, user }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["operation-incidents", op.id], queryFn: () => listIncidents({ operation_id: op.id }) });
  const rows = data?.rows ?? [];
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ date: today(), type: "calidad", description: "" });
  const [busy, setBusy] = useState(false);
  const [creditFor, setCreditFor] = useState(null);   // incidencia desde la que se crea el crédito

  const save = async () => {
    setBusy(true);
    try {
      await createIncident({ ...form, operation_id: op.id, supplier_id: op.supplier_id, supplier_name: op.supplier_name }, user);
      await queryClient.invalidateQueries({ queryKey: ["operation-incidents", op.id] });
      setForm({ date: today(), type: "calidad", description: "" }); setAdding(false);
      toast({ title: "Incidencia registrada", description: CREDIT_TYPES.has(form.type) ? "Si el proveedor nos debe dinero por esto, pulsa «Crédito a favor» en la incidencia." : undefined });
    } catch (err) { toast({ title: "No se pudo registrar", description: friendlyError(err), variant: "destructive" }); }
    finally { setBusy(false); }
  };
  const remove = async (id) => {
    setBusy(true);
    try { await deleteIncident(id); await queryClient.invalidateQueries({ queryKey: ["operation-incidents", op.id] }); }
    catch (err) { toast({ title: "No se pudo quitar", description: friendlyError(err), variant: "destructive" }); }
    finally { setBusy(false); }
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><AlertOctagon size={15} />Incidencias ({rows.length})</h2>
        {canEdit && !adding && <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus size={13} className="mr-1" />Registrar incidencia</Button>}
      </div>
      <p className="text-xs text-muted-foreground">Lo que salió mal con el proveedor en esta operación. Sirven para su clasificación «por incidencias».{data?.demo ? " Se guardan en este navegador hasta que el servidor las publique." : ""}</p>
      {adding && (
        <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-[140px_200px_1fr_auto]">
          <Input type="date" aria-label="Fecha" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))} className="h-9" />
          <select aria-label="Tipo de incidencia" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}>
            {INCIDENT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <Input aria-label="Descripción" placeholder={incidentExample(form.type) ? `Qué pasó… Ej.: ${incidentExample(form.type)}` : "Qué pasó…"} title={incidentExample(form.type) ? `Ejemplo: ${incidentExample(form.type)}` : undefined} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} className="h-9" />
          <div className="flex gap-1.5">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAdding(false)}>Cancelar</Button>
            <Button size="sm" disabled={busy || form.description.trim().length < 3} onClick={save}>Guardar</Button>
          </div>
        </div>
      )}
      {rows.length === 0 ? <p className="text-xs text-muted-foreground">Sin incidencias registradas.</p> : (
        <ul className="divide-y rounded-lg border">
          {rows.map(i => (
            <li key={i.id} className="flex items-start gap-3 px-3 py-2 text-sm">
              <span className="w-24 shrink-0 text-xs text-muted-foreground">{fmt(i.date)}</span>
              <span className="w-40 shrink-0 text-xs font-medium">{incidentTypeLabel(i.type)}</span>
              <span className="flex-1">{i.description}{i.created_by && <span className="text-xs text-muted-foreground"> · {i.created_by}</span>}</span>
              {canEdit && CREDIT_TYPES.has(i.type) && (
                <Button size="sm" variant="ghost" className="h-7 shrink-0 text-xs" disabled={busy} title="Registrar el dinero que el proveedor nos debe por esta incidencia" onClick={() => setCreditFor(i)}>
                  <Wallet size={12} className="mr-1" />Crédito a favor
                </Button>
              )}
              {canEdit && <button type="button" aria-label="Quitar incidencia" disabled={busy} onClick={() => remove(i.id)} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 size={14} /></button>}
            </li>
          ))}
        </ul>
      )}
      <CreditFromOperationDialog open={!!creditFor} onClose={() => setCreditFor(null)} op={op}
        defaults={creditFor ? { concept: `${incidentTypeLabel(creditFor.type)}: ${creditFor.description}` } : undefined}
        why={creditFor ? `Incidencia del ${fmt(creditFor.date)}: «${creditFor.description}». Pon el importe que el proveedor nos debe por ella.` : ""} />
    </Card>
  );
}
