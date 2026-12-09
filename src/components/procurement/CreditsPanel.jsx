import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Plus, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import DemoBanner from "@/components/operations/DemoBanner";
import { listCredits, createCredit, updateCredit, getLookups } from "@/api/commercialClient";
import { useNomenclator } from "@/hooks/useNomenclator";

const PENDIENTE = "Pendiente";
const LIQUIDADO = "Liquidado";
const money = (n, c) => `${Number(n || 0).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c || ""}`.trim();

function NewCreditDialog({ open, onClose, suppliers, onSave, saving }) {
  // Listas de «Validación de Datos»
  const MONEDAS = useNomenclator("moneda").options;
  const [f, setF] = useState({ supplierName: "", amount: "", currency: "USD", operation_code: "", reference_doc: "", concept: "" });
  React.useEffect(() => { if (open) setF({ supplierName: "", amount: "", currency: "USD", operation_code: "", reference_doc: "", concept: "" }); }, [open]);
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));
  const supplier = suppliers.find(s => s.name.toLowerCase() === f.supplierName.trim().toLowerCase());
  const ok = supplier && Number(f.amount) > 0;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Nuevo crédito a favor</DialogTitle><DialogDescription>Importe que el proveedor nos debe aplicar en una próxima operación.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1"><Label className="text-xs">Proveedor</Label>
            <Input list="credit-suppliers" value={f.supplierName} onChange={e => set("supplierName")(e.target.value)} placeholder="Escribe para buscar…" className="h-9" />
            <datalist id="credit-suppliers">{suppliers.map(s => <option key={s.id} value={s.name} />)}</datalist>
          </div>
          <div className="space-y-1"><Label className="text-xs">Importe</Label><Input type="number" min="0" step="0.01" value={f.amount} onChange={e => set("amount")(e.target.value)} className="h-9" /></div>
          <div className="space-y-1"><Label className="text-xs">Moneda</Label>
            <Select value={f.currency} onValueChange={set("currency")}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>{MONEDAS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="space-y-1"><Label className="text-xs">Operación de origen</Label><Input value={f.operation_code} onChange={e => set("operation_code")(e.target.value)} placeholder="Ej. EE71" className="h-9" /></div>
          <div className="space-y-1"><Label className="text-xs">Documento de referencia</Label><Input value={f.reference_doc} onChange={e => set("reference_doc")(e.target.value)} className="h-9" /></div>
          <div className="col-span-2 space-y-1"><Label className="text-xs">Concepto</Label><Input value={f.concept} onChange={e => set("concept")(e.target.value)} className="h-9" /></div>
        </div>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button size="sm" disabled={!ok || saving} onClick={() => onSave({
            supplier_id: supplier.id, amount: Number(f.amount), currency: f.currency, status: PENDIENTE,
            ...Object.fromEntries(["operation_code", "reference_doc", "concept"].map(k => [k, f[k].trim()]).filter(([, v]) => v)),
          })}>{saving ? "Guardando…" : "Guardar"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SettleDialog({ credit, onClose, onSave, saving }) {
  const [doc, setDoc] = useState("");
  React.useEffect(() => { setDoc(""); }, [credit]);
  return (
    <Dialog open={!!credit} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Liquidar crédito</DialogTitle><DialogDescription>{credit ? money(credit.amount, credit.currency) : ""}</DialogDescription></DialogHeader>
        <div className="space-y-1"><Label className="text-xs">Documento con el que se liquidó</Label><Input value={doc} onChange={e => setDoc(e.target.value)} className="h-9" /></div>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button size="sm" disabled={saving} onClick={() => onSave({ status: LIQUIDADO, ...(doc.trim() ? { settled_by_doc: doc.trim() } : {}) })}>{saving ? "Guardando…" : "Marcar como liquidado"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Créditos a favor con proveedores («BD Créditos a favor»). Crear y liquidar: solo administración. */
export default function CreditsPanel() {
  const { isAdmin } = useProcurementUser();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [estado, setEstado] = useState("all");
  const [creating, setCreating] = useState(false);
  const [settling, setSettling] = useState(null);
  const [saving, setSaving] = useState(false);

  const { data, isLoading, error } = useQuery({ queryKey: ["supplier-credits"], queryFn: () => listCredits({}, { examples: true }) });
  const { data: lk } = useQuery({ queryKey: ["lookups"], queryFn: () => getLookups(), staleTime: 5 * 60 * 1000 });
  const suppliers = useMemo(() => [...(lk?.suppliers?.values() ?? [])].sort((a, b) => String(a.name).localeCompare(String(b.name), "es")), [lk]);
  const all = data?.rows ?? [];
  const estados = useMemo(() => [...new Set([PENDIENTE, LIQUIDADO, ...all.map(c => c.status).filter(Boolean)])], [all]);
  const rows = all.filter(c => estado === "all" || c.status === estado);
  const pendientePorMoneda = useMemo(() => {
    const m = {};
    for (const c of all) if (c.status !== LIQUIDADO) m[c.currency || "—"] = (m[c.currency || "—"] ?? 0) + Number(c.amount || 0);
    return Object.entries(m);
  }, [all]);

  const run = async (fn, ok) => {
    setSaving(true);
    try { await fn(); await qc.invalidateQueries({ queryKey: ["supplier-credits"] }); toast({ title: ok }); return true; }
    catch (err) { toast({ title: "No se pudo guardar", description: friendlyError(err), variant: "destructive" }); return false; }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10"><Wallet size={18} className="text-primary" /></div>
        <div className="flex-1">
          <h2 className="text-lg font-bold">Créditos a favor</h2>
          <p className="text-xs text-muted-foreground">
            {!isLoading && <><span className="font-semibold text-foreground">{estado === "all" ? `${all.length} ${all.length === 1 ? "crédito" : "créditos"}` : `${rows.length} de ${all.length} créditos`}</span>{" · "}</>}
            {pendientePorMoneda.length ? <>Pendiente de aplicar: {pendientePorMoneda.map(([c, v]) => money(v, c)).join(" · ")}</> : "Sin créditos pendientes"}
          </p>
        </div>
        <Select value={estado} onValueChange={setEstado}>
          <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">Todos los estados</SelectItem>{estados.map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent>
        </Select>
        {isAdmin && <Button size="sm" onClick={() => setCreating(true)}><Plus size={14} className="mr-1" />Nuevo crédito</Button>}
      </div>

      {data?.example && <DemoBanner what="la lista de créditos a favor" kind="empty" />}
      {data?.missing && <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs">El servidor todavía no tiene los créditos a favor.</p>}
      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">No se pudieron cargar los créditos: {friendlyError(error)}</p>}

      <Card className="overflow-hidden p-0">
        {isLoading ? <div className="space-y-2 p-4">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-8" />)}</div> : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">{all.length ? "Sin resultados con ese filtro." : "Aún no hay créditos a favor."}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Proveedor</TableHead><TableHead>Operación</TableHead><TableHead>Documento</TableHead><TableHead>Concepto</TableHead>
                <TableHead className="text-right">Importe</TableHead><TableHead>Estado</TableHead><TableHead>Liquidado con</TableHead>{isAdmin && <TableHead className="w-24" />}
              </TableRow></TableHeader>
              <TableBody>
                {rows.map(c => (
                  <TableRow key={c.id}>
                    <TableCell className="max-w-[220px] truncate text-sm font-medium">{lk?.suppliers?.get(c.supplier_id)?.name ?? c.supplier_name ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{c.operation_code || "—"}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-xs" title={c.reference_doc ?? ""}>{c.reference_doc || "—"}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground" title={c.concept ?? ""}>{c.concept || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap text-right text-sm font-semibold tabular-nums">{money(c.amount, c.currency)}</TableCell>
                    <TableCell><Badge variant={c.status === LIQUIDADO ? "secondary" : "outline"} className="text-[11px]">{c.status || "—"}</Badge></TableCell>
                    <TableCell className="max-w-[180px] truncate text-xs text-muted-foreground" title={c.settled_by_doc ?? ""}>{c.settled_by_doc || "—"}</TableCell>
                    {isAdmin && <TableCell>{c.status !== LIQUIDADO && !c.example && <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSettling(c)}><CheckCircle2 size={12} className="mr-1" />Liquidar</Button>}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
      <NewCreditDialog open={creating} onClose={() => setCreating(false)} suppliers={suppliers} saving={saving}
        onSave={async (b) => { if (await run(() => createCredit(b), "Crédito registrado")) setCreating(false); }} />
      <SettleDialog credit={settling} onClose={() => setSettling(null)} saving={saving}
        onSave={async (b) => { if (await run(() => updateCredit(settling.id, b), "Crédito liquidado")) setSettling(null); }} />
    </div>
  );
}
