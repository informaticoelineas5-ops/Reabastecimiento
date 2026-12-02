import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getLookups, listImporters } from "@/api/commercialClient";
import { TIPOS_FLUJO, TIPOS_CARGA } from "@/data/catalogos";
import { useNomenclator } from "@/hooks/useNomenclator";

const EMPTY = { flow_type: "importacion", company: "ELINEAS", supplierName: "", merchandise: "", origin_country: "", comercial: "", cargo_type: "", payment_terms: "",
  total_amount: "", currency: "USD", ets: "", eta: "", destination_warehouse: "", importer_id: "", notes: "" };

/** Alta de una operación de compra. El código lo genera el servidor; aquí solo se piden los datos de la negociación. */
export default function NewOperationDialog({ open, onClose, onSubmit, saving, defaultComercial = "" }) {
  // Listas de «Validación de Datos»
  const EMPRESAS = useNomenclator("empresa").options;
  const ALMACENES_DESTINO = useNomenclator("almacen").options;
  const CONDICIONES_PAGO = useNomenclator("condicion_pago").options;
  const MONEDAS = useNomenclator("moneda").options;
  const [f, setF] = useState(EMPTY);
  const { data: lk } = useQuery({ queryKey: ["lookups"], queryFn: () => getLookups(), staleTime: 5 * 60 * 1000, enabled: open });
  const { data: imp } = useQuery({ queryKey: ["importers"], queryFn: listImporters, staleTime: 5 * 60 * 1000, enabled: open });
  useEffect(() => { if (open) setF({ ...EMPTY, comercial: defaultComercial }); }, [open, defaultComercial]);
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));

  const suppliers = useMemo(() => [...(lk?.suppliers?.values() ?? [])].sort((a, b) => String(a.name).localeCompare(String(b.name), "es")), [lk]);
  const supplier = useMemo(() => suppliers.find(s => s.name.toLowerCase() === f.supplierName.trim().toLowerCase()), [suppliers, f.supplierName]);
  const importers = (imp?.rows ?? []).filter(i => i.is_active !== false);
  const ok = !!supplier && f.flow_type && f.company;

  const submit = () => {
    const { supplierName: _nombre, ...rest } = f;
    onSubmit({ ...rest, supplier_id: supplier.id, total_amount: f.total_amount === "" ? undefined : Number(f.total_amount), currency: f.total_amount === "" ? undefined : f.currency });
  };
  const sel = (k, items, ph = "—") => (
    <Select value={f[k] || "_none"} onValueChange={v => set(k)(v === "_none" ? "" : v)}>
      <SelectTrigger className="h-9 text-sm"><SelectValue placeholder={ph} /></SelectTrigger>
      <SelectContent><SelectItem value="_none">—</SelectItem>{items.map(i => <SelectItem key={i.value ?? i} value={i.value ?? i}>{i.label ?? i}</SelectItem>)}</SelectContent>
    </Select>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle>Nueva operación</DialogTitle>
          <DialogDescription>El código lo genera el servidor. Lo demás se completa después desde el detalle de la operación.</DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-y-auto pr-1">
          <div className="space-y-1"><Label className="text-xs">Flujo</Label>
            <Select value={f.flow_type} onValueChange={set("flow_type")}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{TIPOS_FLUJO.map(x => <SelectItem key={x.value} value={x.value}>{x.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label className="text-xs">Empresa</Label>
            <Select value={f.company} onValueChange={set("company")}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{EMPRESAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="col-span-2 space-y-1"><Label className="text-xs">Proveedor</Label>
            <Input list="ops-suppliers" value={f.supplierName} onChange={e => set("supplierName")(e.target.value)} placeholder="Escribe para buscar…" className="h-9 text-sm" />
            <datalist id="ops-suppliers">{suppliers.map(s => <option key={s.id} value={s.name} />)}</datalist>
            {f.supplierName && !supplier && <p className="text-[11px] text-destructive">Elige un proveedor de la lista.</p>}
          </div>
          <div className="space-y-1"><Label className="text-xs">Mercancía</Label><Input value={f.merchandise} onChange={e => set("merchandise")(e.target.value)} className="h-9 text-sm" /></div>
          <div className="space-y-1"><Label className="text-xs">País de origen</Label><Input value={f.origin_country} onChange={e => set("origin_country")(e.target.value)} className="h-9 text-sm" /></div>
          <div className="space-y-1"><Label className="text-xs">Comercial</Label><Input value={f.comercial} onChange={e => set("comercial")(e.target.value)} className="h-9 text-sm" /></div>
          <div className="space-y-1"><Label className="text-xs">Tipo de carga</Label>{sel("cargo_type", TIPOS_CARGA)}</div>
          <div className="space-y-1"><Label className="text-xs">Importe total</Label><Input type="number" min="0" step="0.01" value={f.total_amount} onChange={e => set("total_amount")(e.target.value)} className="h-9 text-sm" /></div>
          <div className="space-y-1"><Label className="text-xs">Moneda</Label>
            <Select value={f.currency} onValueChange={set("currency")}>
              <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{MONEDAS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="col-span-2 space-y-1"><Label className="text-xs">Condición de pago</Label>{sel("payment_terms", CONDICIONES_PAGO)}</div>
          <div className="space-y-1"><Label className="text-xs">ETS (salida)</Label><Input type="date" value={f.ets} onChange={e => set("ets")(e.target.value)} className="h-9 text-sm" /></div>
          <div className="space-y-1"><Label className="text-xs">ETA (llegada)</Label><Input type="date" value={f.eta} onChange={e => set("eta")(e.target.value)} className="h-9 text-sm" /></div>
          <div className="space-y-1"><Label className="text-xs">Almacén de destino</Label>{sel("destination_warehouse", ALMACENES_DESTINO)}</div>
          <div className="space-y-1"><Label className="text-xs">Importadora</Label>
            {importers.length ? sel("importer_id", importers.map(i => ({ value: i.id, label: i.name }))) : <Input disabled placeholder="Sin importadoras cargadas" className="h-9 text-sm" />}
          </div>
          <div className="col-span-2 space-y-1"><Label className="text-xs">Notas</Label><Textarea rows={2} value={f.notes} onChange={e => set("notes")(e.target.value)} /></div>
        </div>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button size="sm" disabled={!ok || saving} onClick={submit}>{saving ? "Creando…" : "Crear operación"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
