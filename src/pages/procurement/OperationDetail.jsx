import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowLeft, CalendarClock, ClipboardCheck, History as HistoryIcon, Plus, Ship, Wallet, FileSignature, ClipboardList } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import DemoBanner from "@/components/operations/DemoBanner";
import PortAlertBadge from "@/components/operations/PortAlertBadge";
import OperationStatusSteps from "@/components/operations/OperationStatusSteps";
import { missingFromError, OP_EXIT_FINAL, historyFieldLabel, historyValue } from "@/utils/operationFlow";
import CreditFromOperationDialog from "@/components/procurement/CreditFromOperationDialog";
import OperationTransitionBar from "@/components/operations/OperationTransitionBar";
import ContainersPanel from "@/components/operations/ContainersPanel";
import IncidentsPanel from "@/components/operations/IncidentsPanel";
import { listContainers, createContainer, updateContainer, deleteContainer } from "@/api/containersClient";
import { derivedImportStatus, OP_CONTAINER_STEPS } from "@/utils/containerFlow";
import AddPaymentDialog from "@/components/operations/AddPaymentDialog";
import { getOperation, updateOperation, addPayment, getOperationHistory, transitionOperation } from "@/api/operationsClient";
import { listImporters } from "@/api/commercialClient";
import {
  TIPOS_CARGA, DOCUMENTOS_OPERACION, ESTADOS_DOCUMENTO,
  ESTADOS_PAGO, flujoLabel, toneClass,
} from "@/data/catalogos";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { useNomenclator } from "@/hooks/useNomenclator";

const fmtDate = (d) => { try { return d ? format(new Date(d + "T00:00:00"), "d MMM yyyy", { locale: es }) : "—"; } catch { return d || "—"; } };
const fmtWhen = (d) => { try { return format(new Date(d), "d MMM yyyy HH:mm", { locale: es }); } catch { return d || ""; } };
const money = (n, c) => `${Number(n || 0).toLocaleString("es", { maximumFractionDigits: 2 })} ${c || ""}`.trim();

// Datos que en importación pasan a cada contenedor (contrato §4.3)
// BL, contenedor, devolución y liberaciones ya no son de la operación: viven en cada contenedor (panel Contenedores)
const CONTAINER_LEVEL = ["received_date"];
// En importación el servidor calcula ETS (ETD más temprana) y ETA (la más próxima sin recibir) desde los contenedores
const FROM_CONTAINERS = ["ets", "eta"];
const LOGISTICA = [
  { k: "ets", label: "ETS (salida)", type: "date" }, { k: "eta", label: "ETA (llegada)", type: "date" },
  { k: "received_date", label: "Recibido en almacén", type: "date" },
  { k: "importer", label: "Importadora" }, { k: "forwarder", label: "Transportista / naviera" },
  // Contrato con la importadora (solo importación): se presenta a Jurídico y Jurídico lo firma
  { k: "legal_submitted_date", label: "Contrato presentado a Jurídico", type: "date", importOnly: true },
  { k: "legal_signed_date", label: "Contrato firmado por Jurídico", type: "date", importOnly: true },
];

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-lg border bg-muted/30 px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-lg font-bold tabular-nums leading-tight">{value ?? "—"}</p>
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function OperationDetail() {
  // Listas de «Validación de Datos»
  const ALMACENES_DESTINO = useNomenclator("almacen").options;
  const CONDICIONES_PAGO = useNomenclator("condicion_pago").options;
  const TRANSPORTISTAS = useNomenclator("transportista").options;
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isAuditor, isAdmin, isComercial, user } = useProcurementUser();
  const readOnly = isAuditor;
  // Los pasos los avanza el comercial (y el admin); el resto solo mira (contrato §4.1)
  const canManage = !isAuditor && (isAdmin || isComercial);

  const { data, isLoading, error } = useQuery({ queryKey: ["operation", id], queryFn: () => getOperation(id) });
  const { data: hist } = useQuery({ queryKey: ["operation-history", id], queryFn: () => getOperationHistory(id) });
  const op = data?.data;
  const { data: impData } = useQuery({ queryKey: ["importers"], queryFn: listImporters, staleTime: 5 * 60 * 1000 });
  const importers = impData?.rows ?? [];
  const importerNames = new Map(importers.map(i => [String(i.id), i.name]));

  const isImport = op?.flow_type === "importacion";
  const { data: contData } = useQuery({ queryKey: ["operation-containers", id], queryFn: () => listContainers(id, op), enabled: !!op && isImport });
  const containers = contData?.rows ?? [];
  // Los pasos de puerto se calculan con los contenedores cuando el servidor los gestiona, o si todo es de ejemplo
  const stepsFromContainers = isImport && containers.length > 0 && (contData?.demo === false || String(id).startsWith("demo-"));

  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [creditAsk, setCreditAsk] = useState(null);   // { defaults, why } al desestimar con pagos hechos
  useEffect(() => {
    if (!op) return;
    setForm(Object.fromEntries([...LOGISTICA.map(l => l.k), "importer_id", "destination_warehouse", "cargo_type", "payment_terms"].map(k => [k, op[k] ?? ""])));
  }, [op]);
  const set = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["operation", id] });
    await queryClient.invalidateQueries({ queryKey: ["operation-history", id] });
    await queryClient.invalidateQueries({ queryKey: ["operations"] });
    await queryClient.invalidateQueries({ queryKey: ["operations-summary"] });
    await queryClient.invalidateQueries({ queryKey: ["operation-containers", id] });
  };
  // Tras tocar un contenedor: en el simulado, el estado de la operación se recalcula aquí (en producción lo hace el servidor)
  const containerRun = async (fn, ok) => run(async () => {
    await fn();
    if (String(id).startsWith("demo-")) {
      const res = await listContainers(id, op);
      const to = derivedImportStatus(op, res.aggregate);
      if (to) await updateOperation(id, { status: to });
    }
  }, ok);
  const run = async (fn, okTitle, onError) => {
    setSaving(true);
    try { await fn(); await refresh(); if (okTitle) toast({ title: okTitle }); return true; }
    catch (err) {
      const handled = onError?.(err);
      if (handled) return handled;
      toast({ title: "No se pudo guardar", description: friendlyError(err), variant: "destructive" }); return false;
    }
    finally { setSaving(false); }
  };

  const saveForm = () => {
    const patch = {};
    for (const [k, v] of Object.entries(form)) {
      if (isImport && FROM_CONTAINERS.includes(k)) continue;   // en importación ETS/ETA salen de los contenedores (solo lectura)
      if ((op[k] ?? "") !== v) patch[k] = v === "" ? null : v;
    }
    if (!Object.keys(patch).length) { toast({ title: "No hay cambios que guardar" }); return; }
    run(() => updateOperation(id, patch), "Operación actualizada");
  };

  if (isLoading) return <div className="space-y-3 p-6">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)}</div>;
  if (error || !op) return (
    <div className="space-y-3 p-6">
      <Link to="/procurement/Operations" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft size={14} />Operaciones</Link>
      <p className="text-sm text-muted-foreground">{error ? friendlyError(error) : "No se encontró la operación."}</p>
    </div>
  );

  const payments = op.payments ?? [];
  const history = hist?.data ?? [];
  const dirty = Object.entries(form).some(([k, v]) => (op[k] ?? "") !== v);

  return (
    <div className="mx-auto max-w-[1200px] 2xl:max-w-[1600px] space-y-4 p-4 md:p-6">
      <Link to="/procurement/Operations" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft size={14} />Operaciones</Link>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10"><Ship size={20} className="text-primary" /></div>
          <div>
            <h1 className="font-mono text-xl font-bold">{op.code}</h1>
            <p className="text-sm text-muted-foreground">{op.supplier_name} · {op.merchandise || "Sin mercancía"} · {flujoLabel(op.flow_type)} · {op.company}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {op.eta_overdue && <Badge variant="outline" className="border-destructive/40 text-destructive"><CalendarClock size={11} className="mr-1" />ETA vencida</Badge>}
          <PortAlertBadge alert={op.port_alert === "ok" ? null : op.port_alert} days={op.days_since_arrival} />
          <Badge variant="outline" className="text-sm">{op.status}</Badge>
        </div>
      </div>

      {data?.demo && <DemoBanner what="el módulo de operaciones" kind={data.example ? "empty" : "missing"} />}

      {(op.supplier_quote_id || op.purchase_order_id) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {op.supplier_quote_id && <Link to={`/procurement/QuoteDetail/${op.supplier_quote_id}`} className="inline-flex items-center gap-1 text-primary hover:underline"><FileSignature size={12} />Nació de la oferta {op.supplier_quote_code ?? ""}</Link>}
          {op.purchase_order_id && <Link to={`/procurement/PurchaseOrderDetail/${op.purchase_order_id}`} className="inline-flex items-center gap-1 text-primary hover:underline"><ClipboardList size={12} />Pedido #{String(op.purchase_order_id).slice(-6).toUpperCase()}</Link>}
        </div>
      )}

      <Card className="space-y-3 p-4">
        <OperationStatusSteps status={op.status} flowType={op.flow_type} pausedFrom={op.paused_from_status} />
        <div className="border-t pt-3">
          <OperationTransitionBar op={op} canManage={canManage} isAdmin={isAdmin} busy={saving} computedSteps={stepsFromContainers ? OP_CONTAINER_STEPS : []} containers={containers}
            onTransition={async (to, reason) => {
              const r = await run(() => transitionOperation(id, to, { reason, isAdmin, who: user?.full_name || user?.email }), `Operación: ${to}`,
                (err) => { const m = missingFromError(err); return m ? { missing: m } : null; });
              // Desestimada con dinero ya pagado: se propone el crédito a favor por lo pagado.
              const pagado = (op.payments ?? []).filter(p => p.status !== "pendiente").reduce((a, p) => a + Number(p.amount || 0), 0);
              if (r === true && to === OP_EXIT_FINAL && pagado > 0) {
                setCreditAsk({ defaults: { amount: pagado, concept: `Pago anticipado; operación desestimada${reason ? `: ${reason}` : ""}` },
                  why: `La operación se desestimó con ${pagado.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${op.currency || ""} ya pagados al proveedor.` });
              }
              return r;
            }} />
        </div>
      </Card>

      {/* Tiempos (los calcula el servidor) */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Pago → recibido" value={op.days_payment_to_received != null ? `${op.days_payment_to_received} d` : null} />
        <Stat label="Tránsito (ETS → ETA)" value={op.days_in_transit != null ? `${op.days_in_transit} d` : null} />
        <Stat label="ETA → recibido" value={op.days_eta_to_received != null ? `${op.days_eta_to_received} d` : null} />
        <Stat label="Días desde la llegada" value={op.days_since_arrival != null ? `${op.days_since_arrival} d` : null}
          hint={op.cargo_type ? `Carga ${op.cargo_type}` : undefined} />
      </div>

      {isImport && (
        <div id="op-contenedores" className="rounded-lg transition-shadow">
        <ContainersPanel rows={containers} canEdit={canManage} busy={saving} demo={contData?.demo}
          freeDaysNote="Los días libres por naviera y tipo de carga se configuran en Variables del sistema."
          onCreate={(b) => containerRun(() => createContainer(id, b, op), "Contenedor añadido")}
          onUpdate={(cid, p) => containerRun(() => updateContainer(id, cid, p, op), "Contenedor actualizado")}
          onDelete={(cid) => containerRun(() => deleteContainer(id, cid, op), "Contenedor quitado")} />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Seguimiento logístico (6) */}
        <Card id="op-logistica" className="space-y-3 p-4 transition-shadow">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold"><Ship size={15} />Seguimiento logístico</h2>
            {!readOnly && <Button size="sm" disabled={!dirty || saving} onClick={saveForm}>{saving ? "Guardando…" : "Guardar"}</Button>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {LOGISTICA.filter(l => (!isImport || !CONTAINER_LEVEL.includes(l.k)) && (isImport || !l.importOnly)).map(l => l.k === "importer" && importers.length ? (
              <div key={l.k} className="space-y-1">
                <Label className="text-xs">{l.label}</Label>
                <Select value={form.importer_id || "_none"} disabled={readOnly} onValueChange={v => set("importer_id")(v === "_none" ? "" : v)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent><SelectItem value="_none">—</SelectItem>{importers.filter(i => i.is_active !== false || i.id === op.importer_id).map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            ) : (
              <div key={l.k} className="space-y-1">
                <Label className="text-xs">{l.label}</Label>
                <Input type={l.type ?? "text"} value={form[l.k] ?? ""} disabled={readOnly || (isImport && FROM_CONTAINERS.includes(l.k))}
                  title={isImport && FROM_CONTAINERS.includes(l.k) ? "En importación sale de los contenedores" : undefined} onChange={e => set(l.k)(e.target.value)} className="h-9 text-sm"
                  list={l.k === "forwarder" ? "op-transportistas" : undefined} />
                {isImport && l.k === "ets" && <p className="text-[11px] text-muted-foreground">La ETD más temprana de los contenedores: se edita en cada uno.</p>}
                {isImport && l.k === "eta" && <p className="text-[11px] text-muted-foreground">La ETA más próxima de los contenedores sin recibir: se edita en cada uno.</p>}
                {l.k === "forwarder" && <datalist id="op-transportistas">{TRANSPORTISTAS.map(t => <option key={t} value={t} />)}</datalist>}
              </div>
            ))}
            {!isImport && <div className="space-y-1">
              <Label className="text-xs">Almacén de destino</Label>
              <Select value={form.destination_warehouse || "_none"} disabled={readOnly} onValueChange={v => set("destination_warehouse")(v === "_none" ? "" : v)}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent><SelectItem value="_none">—</SelectItem>{[...new Set([form.destination_warehouse, ...ALMACENES_DESTINO].filter(Boolean))].map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
              </Select>
            </div>}
            {!isImport && <div className="space-y-1">
              <Label className="text-xs">Tipo de carga</Label>
              <Select value={form.cargo_type || "_none"} disabled={readOnly} onValueChange={v => set("cargo_type")(v === "_none" ? "" : v)}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent><SelectItem value="_none">—</SelectItem>{TIPOS_CARGA.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>}
          </div>
        </Card>

        {/* Pagos (7) */}
        <Card id="op-pagos" className="space-y-3 p-4 transition-shadow">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold"><Wallet size={15} />Pagos</h2>
            {!readOnly && <Button size="sm" variant="outline" disabled={payments.length >= 3 || saving} onClick={() => setPayOpen(true)}><Plus size={13} className="mr-1" />Cuota</Button>}
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Condición de pago</Label>
            <Select value={form.payment_terms || "_none"} disabled={readOnly || saving} onValueChange={v => {
              // Se guarda al elegirla (no depende del botón «Guardar» del seguimiento logístico)
              const val = v === "_none" ? "" : v; set("payment_terms")(val);
              run(() => updateOperation(id, { payment_terms: val || null }), "Condición de pago guardada");
            }}>
              <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent><SelectItem value="_none">—</SelectItem>
                {[...new Set([op.payment_terms, ...CONDICIONES_PAGO].filter(Boolean))].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Ejecutado</span>
              <span className="font-semibold tabular-nums">{op.paid_pct != null ? `${op.paid_pct}%` : "—"} · {money(op.paid_amount, op.currency)} de {money(op.total_amount, op.currency)}</span>
            </div>
            <Progress value={Math.min(100, op.paid_pct ?? 0)} className="h-2" />
          </div>
          {payments.length === 0 ? <p className="py-2 text-xs text-muted-foreground">Sin cuotas registradas.</p> : (
            <ul className="divide-y rounded-lg border">
              {payments.map((p) => {
                const st = ESTADOS_PAGO.find(e => e.value === p.status);
                return (
                  <li key={p.n} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="text-xs text-muted-foreground">Cuota {p.n} · {fmtDate(p.date)}</span>
                    <span className="flex-1 text-right font-medium tabular-nums">{money(p.amount, p.currency)}</span>
                    {p.method && <span className="hidden text-xs text-muted-foreground sm:inline">{p.method}</span>}
                    {p.status && <span className={`rounded-full border px-2 py-0.5 text-[11px] ${toneClass(st?.tone)}`}>{st?.label ?? p.status}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Documentos (10) */}
      <Card className="space-y-3 p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck size={15} />{isImport ? "Documentos" : "Documentos y liberaciones"}</h2>
        <p className="text-xs text-muted-foreground">
          <strong className="text-foreground">Documentos entregados a Economía:</strong> cuando la mercancía se recibe, entrega a Economía la factura y los papeles del proveedor (los cuentan contra la foto de la recepción) y márcalo en <strong className="text-foreground">OK</strong>. «No aplica» si esta operación no lleva factura que entregar.
        </p>
        {isImport && <p className="text-xs text-muted-foreground">Las liberaciones (INHEM, veterinaria, fitosanitario, ONURE) se marcan en cada contenedor. El permiso de ozono es de la importadora.</p>}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {DOCUMENTOS_OPERACION.filter(d => (data?.demo || d.key in op) && (!isImport || d.key === "docs_delivered_economia")).map(d => {
            const v = op[d.key] ?? "pendiente";
            const st = ESTADOS_DOCUMENTO.find(e => e.value === v);
            return (
              <div key={d.key} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                <span className="text-sm">{d.label}</span>
                <Select value={v} disabled={readOnly || saving} onValueChange={(nv) => run(() => updateOperation(id, { [d.key]: nv }))}>
                  <SelectTrigger className={`h-7 w-[104px] border text-xs ${toneClass(st?.tone)}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{[...ESTADOS_DOCUMENTO, ...(st ? [] : [{ value: v, label: String(v) }])].map(e => <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            );
          })}
        </div>
      </Card>

      <IncidentsPanel op={op} canEdit={canManage} user={user} />

      {/* Historial */}
      <Card className="space-y-3 p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><HistoryIcon size={15} />Historial de cambios</h2>
        {history.length === 0 ? <p className="text-xs text-muted-foreground">Aún no hay cambios registrados.</p> : (
          <ul className="space-y-1.5">
            {history.map((h, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-xs">
                <span className="text-muted-foreground">{fmtWhen(h.when)}</span>
                <span className="font-medium">{h.who}</span>
                <span>cambió <strong>{historyFieldLabel(h.field)}</strong>{h.from != null && h.from !== "" ? <> de «{historyValue(h.from, importerNames)}»</> : null} a «{historyValue(h.to, importerNames)}»</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CreditFromOperationDialog open={!!creditAsk} onClose={() => setCreditAsk(null)} op={op} defaults={creditAsk?.defaults} why={creditAsk?.why} />
      <AddPaymentDialog open={payOpen} onClose={() => setPayOpen(false)} saving={saving} defaultCurrency={op.currency} nextN={payments.length + 1}
        total={op.total_amount} paid={op.paid_amount ?? payments.reduce((a, p) => a + Number(p.amount || 0), 0)} terms={op.payment_terms} simple={!data?.demo}
        onSubmit={async (p) => { if (await run(() => addPayment(id, p), "Cuota registrada")) setPayOpen(false); }} />
    </div>
  );
}
