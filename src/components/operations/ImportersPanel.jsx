import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Landmark, Pin, PinOff, X } from "lucide-react";
import ColumnChooser from "@/components/common/ColumnChooser";
import { useColumnLayout } from "@/hooks/useColumnLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import DemoBanner from "@/components/operations/DemoBanner";
import { listImporters, createImporter, updateImporter, getImportersSummary } from "@/api/commercialClient";
import { saveWithPending, mergePending } from "@/lib/pendingFields";

const NAME_KEYS = ["importer", "importer_name", "name", "label", "group", "key"];
const nameOf = (r) => { const k = NAME_KEYS.find(x => typeof r?.[x] === "string" && r[x]); return k ? r[k] : null; };
const fmtDate = (d) => (d ? String(d).slice(0, 10) : "—");

const dash = <span className="text-muted-foreground">—</span>;
const siNo = (v) => (v == null ? dash : <span className={`text-xs font-semibold ${v ? "text-success" : "text-destructive"}`}>{v ? "Sí" : "No"}</span>);
const contactCell = (k) => (i) => {
  const c = (i.contacts ?? [])[k];
  return c && (c.name || c.phone) ? (<><div className="truncate">{c.name || "—"}</div><div className="truncate text-xs text-muted-foreground">{[c.position ?? c.cargo, c.phone ?? c.telefono].filter(Boolean).join(" · ")}</div></>) : dash;
};
const statOf = (i, statsByName) => i.stats ?? statsByName.get(String(i.name).toLowerCase());

// Columnas de la lista, con los nombres de la pestaña «BD Imp». Las de abajo empiezan ocultas; cada usuario elige y ordena las suyas.
const COLS = [
  { id: "no", label: "No.", w: 70, td: "tabular-nums text-muted-foreground", cell: (i, ctx) => ctx.n },
  { id: "name", label: "Nombre de la importadora", w: 260, td: "font-medium", cell: (i) => i.name },
  { id: "status", label: "Estado", w: 110, cell: (i) => <Badge variant={i.is_active === false ? "outline" : "secondary"} className="text-[11px]">{i.is_active === false ? "Inactiva" : "Activa"}</Badge> },
  { id: "address", label: "Dirección", w: 280, trunc: true, td: "text-xs", cell: (i) => i.address || dash },
  ...[0, 1, 2, 3, 4, 5].map(k => ({ id: `c${k + 1}`, label: `Contacto ${k + 1}`, w: 220, trunc: true, cell: contactCell(k) })),
  { id: "ctto_e", label: "Contrato E", w: 110, cell: (i) => siNo(i.contract_e) },
  { id: "ctto_s", label: "Contrato S", w: 110, cell: (i) => siNo(i.contract_s) },
  { id: "ozone", label: "Licencia ozono", w: 200, trunc: true, cell: (i) => (i.ozone_license == null ? dash
    : <span className="text-xs"><span className={`font-semibold ${i.ozone_license ? "text-success" : "text-muted-foreground"}`}>{i.ozone_license ? "Sí" : "No"}</span>{i.ozone_license_notes ? <span className="text-muted-foreground"> · {i.ozone_license_notes}</span> : null}</span>) },
  { id: "ops", label: "Operaciones", w: 130, th: "text-right", td: "text-right tabular-nums", cell: (i, ctx) => ctx.s?.operations ?? "—" },
  { id: "last", label: "Última operación", w: 160, cell: (i, ctx) => fmtDate(ctx.s?.last_operation ?? ctx.s?.last_operation_date) },
  { id: "avg", label: "ETA → recibido", w: 150, th: "text-right", td: "text-right tabular-nums", cell: (i, ctx) => (ctx.s?.avg_days_eta_to_received != null ? `${Math.round(ctx.s.avg_days_eta_to_received)} d` : "—") },
  { id: "notes", label: "Notas", w: 320, trunc: true, td: "text-xs text-muted-foreground", cell: (i) => i.notes || "—" },
];
const COLS_BY_ID = Object.fromEntries(COLS.map(c => [c.id, c]));
const COL_ORDER = COLS.map(c => c.id);
const COL_HIDDEN = ["address", "c2", "c3", "c4", "c5", "c6"];
const PIN_COUNT = 3;

const MAX_CONTACTS = 6;
const emptyContact = () => ({ name: "", position: "", phone: "" });
const toContacts = (list) => (Array.isArray(list) ? list : []).map(c => ({
  name: c?.name ?? "", position: c?.position ?? c?.cargo ?? "", phone: String(c?.phone ?? c?.telefono ?? ""),
}));

function ImporterDialog({ open, onClose, importer, onSave, saving }) {
  const [f, setF] = useState({ name: "", notes: "", address: "", contacts: [], is_active: true, contract_e: false, contract_s: false, ozone_license: false, ozone_license_notes: "" });
  React.useEffect(() => {
    if (open) setF({ name: importer?.name ?? "", notes: importer?.notes ?? "", address: importer?.address ?? "", contacts: toContacts(importer?.contacts),
      is_active: importer?.is_active !== false,
      contract_e: !!importer?.contract_e, contract_s: !!importer?.contract_s, ozone_license: !!importer?.ozone_license, ozone_license_notes: importer?.ozone_license_notes ?? "" });
  }, [open, importer]);
  const setContact = (k, key, v) => setF(p => ({ ...p, contacts: p.contacts.map((c, i) => (i === k ? { ...c, [key]: v } : c)) }));
  const cleanContacts = () => f.contacts
    .map(c => ({ name: c.name.trim(), position: c.position.trim(), phone: c.phone.trim() }))
    .filter(c => c.name || c.position || c.phone)
    .map(c => Object.fromEntries(Object.entries(c).filter(([, v]) => v)));
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>{importer ? "Editar importadora" : "Nueva importadora"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label className="text-xs">Nombre</Label><Input value={f.name} onChange={e => setF(p => ({ ...p, name: e.target.value }))} className="h-9" /></div>
          <div className="space-y-1"><Label className="text-xs">Dirección</Label><Input value={f.address} onChange={e => setF(p => ({ ...p, address: e.target.value }))} className="h-9" /></div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Contactos</Label>
              {f.contacts.length < MAX_CONTACTS && (
                <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => setF(p => ({ ...p, contacts: [...p.contacts, emptyContact()] }))}>
                  <Plus size={12} />Añadir contacto
                </Button>
              )}
            </div>
            {f.contacts.length === 0 && <p className="text-xs text-muted-foreground">Sin contactos.</p>}
            {f.contacts.map((c, k) => (
              <div key={k} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-1.5">
                <Input placeholder="Nombre" aria-label={`Nombre del contacto ${k + 1}`} value={c.name} onChange={e => setContact(k, "name", e.target.value)} className="h-8 text-sm" />
                <Input placeholder="Cargo" aria-label={`Cargo del contacto ${k + 1}`} value={c.position} onChange={e => setContact(k, "position", e.target.value)} className="h-8 text-sm" />
                <Input placeholder="Teléfono" aria-label={`Teléfono del contacto ${k + 1}`} value={c.phone} onChange={e => setContact(k, "phone", e.target.value)} className="h-8 text-sm" />
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={`Quitar contacto ${k + 1}`}
                  onClick={() => setF(p => ({ ...p, contacts: p.contacts.filter((_, i) => i !== k) }))}><X size={13} /></Button>
              </div>
            ))}
          </div>
          <div className="space-y-1"><Label className="text-xs">Notas</Label><Textarea rows={3} value={f.notes} onChange={e => setF(p => ({ ...p, notes: e.target.value }))} /></div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 text-sm"><Switch checked={f.contract_e} onCheckedChange={v => setF(p => ({ ...p, contract_e: v }))} />Contrato con Elíneas</label>
            <label className="flex items-center gap-2 text-sm"><Switch checked={f.contract_s} onCheckedChange={v => setF(p => ({ ...p, contract_s: v }))} />Contrato con Sumi</label>
          </div>
          <div className="space-y-1 rounded-lg border p-2.5">
            <label className="flex items-center gap-2 text-sm"><Switch checked={f.ozone_license} onCheckedChange={v => setF(p => ({ ...p, ozone_license: v }))} />Tiene licencia de ozono</label>
            <p className="text-[11px] text-muted-foreground">Equipos con gas (p. ej. splits). Es de la importadora, por producto; ya no se marca en cada operación.</p>
            {f.ozone_license && <Input placeholder="Productos que cubre…" aria-label="Productos que cubre la licencia de ozono" value={f.ozone_license_notes} onChange={e => setF(p => ({ ...p, ozone_license_notes: e.target.value }))} className="h-9" />}
          </div>
          <label className="flex items-center gap-2 text-sm"><Switch checked={f.is_active} onCheckedChange={v => setF(p => ({ ...p, is_active: v }))} />Activa</label>
        </div>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button size="sm" disabled={!f.name.trim() || saving} onClick={() => onSave({ name: f.name.trim(), notes: f.notes.trim() || null, is_active: f.is_active },
            { address: f.address.trim() || null, contacts: cleanContacts(),
              contract_e: f.contract_e, contract_s: f.contract_s, ozone_license: f.ozone_license, ozone_license_notes: f.ozone_license ? f.ozone_license_notes.trim() || null : null })}>{saving ? "Guardando…" : "Guardar"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Catálogo de importadoras («BD Imp») con lo que han operado. Alta y edición solo para administración. */
export default function ImportersPanel() {
  const { isAdmin } = useProcurementUser();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(undefined);   // undefined = cerrado · null = nueva · objeto = editar
  const [saving, setSaving] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ["importers", "panel"], queryFn: () => listImporters({ examples: true }) });
  const { data: summary = [] } = useQuery({ queryKey: ["importers-summary"], queryFn: getImportersSummary, staleTime: 2 * 60 * 1000 });

  const { user } = useProcurementUser();
  const { order: colOrder, hidden: colHidden, change: changeCols } = useColumnLayout("importadoras-columnas", user?.email ?? "", COL_ORDER, COL_HIDDEN);
  const cols = colOrder.filter(id => !colHidden.has(id)).map(id => COLS_BY_ID[id]).filter(Boolean);
  const [fijar, setFijar] = useState(() => { try { return localStorage.getItem("reab_importadoras_fijar") !== "0"; } catch { return true; } });
  const toggleFijar = () => setFijar(v => { const n = !v; try { localStorage.setItem("reab_importadoras_fijar", n ? "1" : "0"); } catch { /* sin almacenamiento */ } return n; });
  const pinLeft = {}; { let acc = 0; cols.slice(0, PIN_COUNT).forEach(c => { pinLeft[c.id] = acc; acc += c.w; }); }
  const cellStyle = (c) => (fijar && c.id in pinLeft
    ? { position: "sticky", left: pinLeft[c.id], zIndex: 15, minWidth: c.w, width: c.w }
    : { minWidth: c.w, ...(c.trunc ? { maxWidth: c.w } : {}) });
  const lastPinned = fijar ? cols[Math.min(PIN_COUNT, cols.length) - 1]?.id : null;

  const statsByName = useMemo(() => new Map(summary.map(r => [String(nameOf(r) ?? "").toLowerCase(), r])), [summary]);
  const rows = (data?.rows ?? []).map(r => mergePending("Importer", r));

  // Contratos y licencia de ozono son campos nuevos: si el servidor aún no los admite se guardan en este navegador
  const guardar = async (body, extra = {}) => {
    setSaving(true);
    try {
      await saveWithPending({ entity: "Importer", id: edit?.id, base: body, optional: extra,
        save: (p) => (edit ? updateImporter(edit.id, p) : createImporter(p)) });
      await qc.invalidateQueries({ queryKey: ["importers"] });
      toast({ title: edit ? "Importadora actualizada" : "Importadora creada" });
      setEdit(undefined);
    } catch (err) { toast({ title: "No se pudo guardar", description: friendlyError(err), variant: "destructive" }); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10"><Landmark size={18} className="text-primary" /></div>
        <div className="flex-1">
          <h2 className="text-lg font-bold">Importadoras</h2>
          <p className="text-xs text-muted-foreground">{rows.length} importadora(s) · las operaciones se enlazan con una de ellas</p>
        </div>
        <Button type="button" variant={fijar ? "default" : "outline"} size="sm" className="h-7 gap-1 px-2 text-xs" onClick={toggleFijar}
          title={fijar ? "Soltar: las columnas vuelven a moverse con el resto" : "Fijar las 3 primeras columnas de la tabla para que no se muevan al desplazarte a la derecha"}>
          {fijar ? <PinOff size={12} /> : <Pin size={12} />}{fijar ? "Soltar columnas" : "Fijar 3 primeras columnas"}
        </Button>
        <ColumnChooser columns={COLS} sections={{}} order={colOrder} hidden={colHidden} defaultOrder={COL_ORDER} defaultHidden={COL_HIDDEN} onChange={changeCols} />
        {isAdmin && <Button size="sm" onClick={() => setEdit(null)}><Plus size={14} className="mr-1" />Nueva importadora</Button>}
      </div>

      {data?.example && <DemoBanner what="el catálogo de importadoras" kind="empty" />}
      {data?.missing && <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs">El servidor todavía no tiene el catálogo de importadoras.</p>}
      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">No se pudieron cargar las importadoras: {friendlyError(error)}</p>}

      <Card className="overflow-hidden p-0">
        {isLoading ? <div className="space-y-2 p-4">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-8" />)}</div> : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">Aún no hay importadoras. Se cargan con la migración del libro («BD Imp») o a mano.</p>
        ) : (
          <div className="max-h-[calc(100vh-20rem)] min-h-[280px] overflow-auto">
            <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  {cols.map(c => (
                    <th key={c.id} style={{ ...cellStyle(c), zIndex: fijar && c.id in pinLeft ? 30 : 20 }}
                      className={`sticky top-0 h-11 whitespace-nowrap border-b border-border bg-muted px-4 text-left text-xs font-semibold text-muted-foreground ${c.th ?? ""} ${c.id === lastPinned ? "border-r" : ""}`}>{c.label}</th>
                  ))}
                  {isAdmin && <th className="sticky top-0 z-20 h-11 w-12 border-b border-border bg-muted" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((i, idx) => {
                  const ctx = { n: idx + 1, s: statOf(i, statsByName) };
                  return (
                    <tr key={i.id} className="group">
                      {cols.map(c => (
                        <td key={c.id} style={cellStyle(c)}
                          className={`border-b border-border/60 px-4 py-3.5 align-middle leading-snug ${c.trunc ? "truncate" : "whitespace-nowrap"} ${c.td ?? ""} ${fijar && c.id in pinLeft ? "bg-card group-hover:bg-muted" : "group-hover:bg-muted/50"} ${c.id === lastPinned ? "border-r" : ""}`}>
                          {c.cell(i, ctx)}
                        </td>
                      ))}
                      {isAdmin && <td className="border-b border-border/60 px-2 group-hover:bg-muted/50">{!i.example && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEdit(i)} aria-label="Editar"><Pencil size={13} /></Button>}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <ImporterDialog open={edit !== undefined} onClose={() => setEdit(undefined)} importer={edit} onSave={guardar} saving={saving} />
    </div>
  );
}
