import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Anchor, CalendarClock, ListFilter, Pin, PinOff, Plus, Ship, Truck, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import NewOperationDialog from "@/components/operations/NewOperationDialog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FilterBar, FilterField, FilterSearch } from "@/components/common/FilterBar";
import KpiCard from "@/components/common/KpiCard";
import DemoBanner from "@/components/operations/DemoBanner";
import PortAlertBadge from "@/components/operations/PortAlertBadge";
import { listOperations, createOperation } from "@/api/operationsClient";
import { TIPOS_FLUJO, flujoLabel, TODOS_ESTADOS_OPERACION, PORT_ALERTS, DOCUMENTOS_OPERACION, TIPOS_CARGA } from "@/data/catalogos";
import { useNomenclator } from "@/hooks/useNomenclator";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import ColumnChooser from "@/components/common/ColumnChooser";
import { useColumnLayout } from "@/hooks/useColumnLayout";

const fmtDate = (d) => { try { return d ? format(new Date(d + "T00:00:00"), "d MMM yy", { locale: es }) : "—"; } catch { return d || "—"; } };

const money = (n, c) => (n == null ? "—" : `${Number(n).toLocaleString("es", { maximumFractionDigits: 2 })} ${c || ""}`.trim());
const dias = (n) => (n != null ? `${n} d` : "—");
const dash = <span className="text-muted-foreground">—</span>;
const muted = (v) => (v || v === 0 ? v : dash);
// Pago importadora: número, texto o (migrado) objeto { amount_cup, amount_usd, amount_mlc }
const importerPayment = (v, cur) => {
  if (v == null || v === "") return dash;
  if (typeof v === "number") return money(v, cur);
  let o = v;
  if (typeof v === "string") { try { o = JSON.parse(v); } catch { return v; } }
  if (o && typeof o === "object") {
    const parts = Object.entries(o)
      .filter(([, n]) => n != null && n !== "")
      .map(([k, n]) => money(n, k.replace(/^amount_/, "").toUpperCase()));
    return parts.length ? parts.join(" · ") : dash;
  }
  return String(v);
};
const dayDiff = (a, b) => {   // días de a a b (fechas AAAA-MM-DD)
  if (!a || !b) return null;
  const d = (new Date(String(b).slice(0, 10)) - new Date(String(a).slice(0, 10))) / 86400000;
  return Number.isFinite(d) ? Math.round(d) : null;
};
const DOC_LOOK = { ok: ["Listo", "text-success"], pendiente: ["Pendiente", "text-warning"], no_aplica: ["No aplica", "text-muted-foreground"] };
const docCell = (key) => (o) => { const l = DOC_LOOK[o[key]]; return l ? <span className={`text-xs font-medium ${l[1]}`}>{l[0]}</span> : dash; };
const docsResumen = (o) => {   // cuántos de los documentos que aplican ya están listos
  const ks = DOCUMENTOS_OPERACION.map(d => d.key).filter(k => k in o && o[k] !== "no_aplica");
  return ks.length ? `${ks.filter(k => o[k] === "ok").length}/${ks.length} listos` : "—";
};
const payCell = (i) => (o) => {   // cuota i: fecha y monto
  const p = (o.payments ?? [])[i];
  return p ? (<><div>{fmtDate(p.date)}</div><div className="text-xs tabular-nums text-muted-foreground">{money(p.amount, p.currency ?? o.currency)}</div></>) : dash;
};
const R = "text-right tabular-nums";

// Columnas de la lista (w = ancho en px; trunc = recorta el texto largo). Cada usuario elige cuáles ver y en qué orden
// (se guarda por usuario); las marcadas en COL_HIDDEN empiezan ocultas. Los nombres siguen los encabezados del sheet «BD 26 M.I».
const COLS = [
  { id: "code", label: "Código", w: 140, cell: (o) => (<><Link to={`/procurement/OperationDetail/${o.id}`} className="font-mono text-xs font-semibold text-primary hover:underline" onClick={(ev) => ev.stopPropagation()}>{o.code}</Link><div className="text-[11px] text-muted-foreground">{flujoLabel(o.flow_type)}</div></>) },
  { id: "supplier", label: "Proveedor", w: 200, trunc: true, cell: (o) => muted(o.supplier_name) },
  { id: "merchandise", label: "Mercancía", w: 170, trunc: true, cell: (o) => muted(o.merchandise) },
  { id: "comercial", label: "Comercial", w: 130, cell: (o) => muted(o.comercial) },
  { id: "company", label: "Empresa", w: 110, cell: (o) => muted(o.company) },
  { id: "status", label: "Estado", w: 190, cell: (o) => <Badge variant="secondary" className="whitespace-nowrap text-[11px]">{o.status}</Badge> },
  { id: "ets", label: "ETS (salida)", w: 120, cell: (o) => fmtDate(o.ets) },
  { id: "eta", label: "ETA (llegada)", w: 150, cell: (o) => (<>{fmtDate(o.eta)}{o.eta_overdue && <span className="ml-1.5 text-[10px] font-semibold text-destructive">vencida</span>}</>) },
  { id: "total", label: "Importe", w: 140, th: "text-right", td: R, cell: (o) => money(o.total_amount, o.currency) },
  { id: "paid", label: "% pagado proveedor", w: 160,
    cell: (o) => (o.paid_pct != null
      ? <div className="flex items-center gap-2"><Progress value={Math.min(100, o.paid_pct)} className="h-1.5 w-16" /><span className="text-xs tabular-nums">{o.paid_pct}%</span></div>
      : dash) },
  { id: "mariel", label: "Mariel (puerto)", w: 160,
    cell: (o) => (o.port_alert && o.port_alert !== "ok"
      ? <PortAlertBadge alert={o.port_alert} days={o.days_since_arrival} />
      : <span className="text-xs text-muted-foreground">{o.days_since_arrival != null ? `En plazo · ${o.days_since_arrival} d` : "—"}</span>) },
  { id: "containers", label: "Contenedores", w: 150,
    cell: (o) => (o.containers_count
      ? <span className="text-xs tabular-nums">{o.containers_count} cont.{o.containers_progress && o.containers_progress.total > 1 ? <span className="text-muted-foreground"> · {o.containers_progress.stage} {o.containers_progress.done}/{o.containers_progress.total}</span> : null}</span>
      : dash) },
  { id: "importer", label: "Importadora", w: 180, trunc: true, cell: (o) => muted(o.importer) },
  { id: "destination", label: "Almacén destino", w: 140, cell: (o) => muted(o.destination_warehouse) },
  { id: "origin", label: "País de origen", w: 130, cell: (o) => muted(o.origin_country) },
  { id: "cargo", label: "Carga", w: 110, cell: (o) => muted(TIPOS_CARGA.find(c => c.value === o.cargo_type)?.label ?? o.cargo_type) },
  { id: "forwarder", label: "Transportista", w: 160, trunc: true, cell: (o) => muted(o.forwarder) },
  { id: "pay1", label: "1er pago", w: 140, cell: payCell(0) },
  { id: "pay2", label: "2do pago", w: 140, cell: payCell(1) },
  { id: "pay3", label: "3er pago", w: 140, cell: payCell(2) },
  { id: "terms", label: "Condiciones de pago", w: 220, trunc: true, td: "text-xs", cell: (o) => muted(o.payment_terms) },
  { id: "paid_amount", label: "Monto pagado", w: 140, th: "text-right", td: R, cell: (o) => money(o.paid_amount, o.currency) },
  { id: "legal_sub", label: "Presentado a Jurídico", w: 160, cell: (o) => fmtDate(o.legal_submitted_date) },
  { id: "legal_sign", label: "Firma de Jurídico", w: 150, cell: (o) => fmtDate(o.legal_signed_date) },
  { id: "imp_payment", label: "Pago importadora", w: 150, th: "text-right", td: R, cell: (o) => importerPayment(o.importer_payment, o.currency) },
  { id: "doc_eko", label: "Entrega docs Economía", w: 170, cell: docCell("docs_delivered_economia") },
  { id: "docs", label: "Documentos (resumen)", w: 160, td: "text-xs", cell: docsResumen },
  { id: "received", label: "Fecha de recibido", w: 150, cell: (o) => fmtDate(o.received_date) },
  { id: "inv_date", label: "Recibido en inventario", w: 170, cell: (o) => fmtDate(o.inventory_received_date) },
  { id: "tkc_date", label: "Facturado TKC", w: 140, cell: (o) => fmtDate(o.invoiced_tkc_date) },
  { id: "versat_date", label: "Facturado Versat", w: 150, cell: (o) => fmtDate(o.invoiced_versat_date) },
  { id: "notes", label: "Notas", w: 240, trunc: true, td: "text-xs", cell: (o) => muted(o.notes) },
  { id: "transit", label: "Tiempo de tránsito", w: 150, th: "text-right", td: R, cell: (o) => dias(o.days_in_transit) },
  { id: "pay_recv", label: "Recibido − fecha de pago", w: 180, th: "text-right", td: R, cell: (o) => dias(o.days_payment_to_received) },
  { id: "pay_eta", label: "ETA − fecha de pago", w: 160, th: "text-right", td: R, cell: (o) => dias(dayDiff(o.payments?.[0]?.date, o.eta)) },
  { id: "recv_eta", label: "Recibido − ETA", w: 140, th: "text-right", td: R, cell: (o) => dias(dayDiff(o.eta, o.received_date)) },
  { id: "since_arrival", label: "Días desde llegada", w: 150, th: "text-right", td: R, cell: (o) => dias(o.days_since_arrival) },
];
const COLS_BY_ID = Object.fromEntries(COLS.map(c => [c.id, c]));
const COL_ORDER = COLS.map(c => c.id);
const COL_VISIBLE = new Set(["code", "supplier", "merchandise", "comercial", "company", "status", "ets", "eta", "total", "paid", "mariel", "containers", "importer", "destination"]);
const COL_HIDDEN = COLS.map(c => c.id).filter(id => !COL_VISIBLE.has(id));
const PIN_COUNT = 3;

export default function Operations() {
  // Listas de «Validación de Datos»
  const EMPRESAS = useNomenclator("empresa").options;
  const { isLoading: loadingUser, user, isComercial, isAdmin } = useProcurementUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  // Lo normal es que la operación nazca al aprobarse su Oferta; crearla a mano queda para el admin (cargar antiguas)
  const canCreate = isAdmin;
  const { order: colOrder, hidden: colHidden, change: changeCols } = useColumnLayout("operaciones-columnas", user?.email ?? "", COL_ORDER, COL_HIDDEN);
  const cols = colOrder.filter(id => !colHidden.has(id)).map(id => COLS_BY_ID[id]).filter(Boolean);
  const [fijar, setFijar] = useState(() => { try { return localStorage.getItem("reab_operaciones_fijar") !== "0"; } catch { return true; } });
  const toggleFijar = () => setFijar(v => { const n = !v; try { localStorage.setItem("reab_operaciones_fijar", n ? "1" : "0"); } catch { /* sin almacenamiento */ } return n; });
  const pinLeft = {}; { let acc = 0; cols.slice(0, PIN_COUNT).forEach(c => { pinLeft[c.id] = acc; acc += c.w; }); }
  const cellStyle = (c) => (fijar && c.id in pinLeft
    ? { position: "sticky", left: pinLeft[c.id], zIndex: 15, minWidth: c.w, width: c.w }
    : { minWidth: c.w, ...(c.trunc ? { maxWidth: c.w } : {}) });
  const lastPinned = fijar ? cols[Math.min(PIN_COUNT, cols.length) - 1]?.id : null;
  const [f, setF] = useState({ search: "", flow_type: "all", status: "all", comercial: "all", company: "all", port_alert: "all", overdue: false });
  const set = (k) => (v) => setF(p => ({ ...p, [k]: v }));

  const { data, isLoading } = useQuery({ queryKey: ["operations"], queryFn: () => listOperations({}), enabled: !loadingUser });

  // El servidor ya limita a un comercial a sus operaciones; esto solo filtra lo ya cargado.
  const all = data?.rows ?? [];
  const comerciales = useMemo(() => [...new Set(all.map(o => o.comercial).filter(Boolean))].sort(), [all]);
  const rows = useMemo(() => {
    const q = f.search.trim().toLowerCase();
    return all.filter(o =>
      (f.flow_type === "all" || o.flow_type === f.flow_type) &&
      (f.status === "all" || o.status === f.status) &&
      (f.comercial === "all" || o.comercial === f.comercial) &&
      (f.company === "all" || o.company === f.company) &&
      (f.port_alert === "all" || o.port_alert === f.port_alert) &&
      (!f.overdue || o.eta_overdue) &&
      (!q || [o.code, o.supplier_name, o.merchandise, ...(o.container_numbers ?? []), ...(o.bl_numbers ?? [])].some(v => (v || "").toLowerCase().includes(q))));
  }, [all, f]);

  // Los indicadores salen de lo ya cargado (el servidor manda `eta_overdue` y `port_alert` en cada operación)
  const t = useMemo(() => ({
    operations: all.length,
    eta_overdue: all.filter(o => o.eta_overdue).length,
    port_overdue: all.filter(o => o.port_alert === "overdue_extraction" || o.port_alert === "overdue_return").length,
  }), [all]);

  const crear = async (body) => {
    setSaving(true);
    try {
      const r = await createOperation(body);
      await queryClient.invalidateQueries({ queryKey: ["operations"] });
      toast({ title: "Operación creada", description: r.data?.code });
      setCreating(false);
      if (r.data?.id) navigate(`/procurement/OperationDetail/${r.data.id}`);
    } catch (err) { toast({ title: "No se pudo crear", description: friendlyError(err), variant: "destructive" }); }
    finally { setSaving(false); }
  };
  const hayFiltros = f.search || ["flow_type", "status", "comercial", "company", "port_alert"].some(k => f[k] !== "all") || f.overdue;

  if (loadingUser || isLoading) return <div className="space-y-3 p-6">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}</div>;

  return (
    <div className="mx-auto max-w-[1500px] 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] space-y-4 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10"><Ship size={18} className="text-primary" /></div>
        <div className="flex-1">
          <h1 className="text-xl font-bold">Operaciones</h1>
          <p className="text-xs text-muted-foreground">
            {rows.length} de {all.length} operación(es){isComercial && user ? " — las tuyas" : ""}
          </p>
        </div>
        <Button type="button" variant={fijar ? "default" : "outline"} size="sm" className="h-7 gap-1 px-2 text-xs" onClick={toggleFijar}
          title={fijar ? "Soltar: las columnas vuelven a moverse con el resto" : "Fijar las 3 primeras columnas de la tabla para que no se muevan al desplazarte a la derecha"}>
          {fijar ? <PinOff size={12} /> : <Pin size={12} />}{fijar ? "Soltar columnas" : "Fijar 3 primeras columnas"}
        </Button>
        <ColumnChooser columns={COLS} sections={{}} order={colOrder} hidden={colHidden} defaultOrder={COL_ORDER} defaultHidden={COL_HIDDEN} onChange={changeCols} />
        {canCreate && <Button size="sm" variant="outline" onClick={() => setCreating(true)} title="Las operaciones nacen al aprobarse su oferta. Esto es para cargar operaciones antiguas."><Plus size={14} className="mr-1" />Cargar operación antigua</Button>}
      </div>
      <NewOperationDialog open={creating} onClose={() => setCreating(false)} onSubmit={crear} saving={saving} defaultComercial={user?.full_name ?? ""} />

      {data?.demo && <DemoBanner what="el módulo de operaciones" kind={data.example ? "empty" : "missing"} />}
      {data?.local && !data?.demo && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs">Arriba aparecen también las operaciones creadas al aprobar ofertas de prueba: viven en este navegador hasta que el servidor publique las Ofertas.</p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard title="Operaciones" value={t.operations} icon={Truck} tone="primary" />
        <KpiCard title="ETA vencida" value={t.eta_overdue} icon={CalendarClock} tone="warning" subtitle="No recibidas" onClick={() => set("overdue")(!f.overdue)} />
        <KpiCard title="Mariel vencido" value={t.port_overdue} icon={Anchor} tone="destructive" subtitle="Extracción o devolución"
          onClick={() => set("port_alert")(f.port_alert === "overdue_extraction" ? "all" : "overdue_extraction")} />
        <KpiCard title="Comerciales" value={comerciales.length} icon={User} tone="info" />
      </div>

      <FilterBar>
        <FilterSearch value={f.search} onChange={set("search")} placeholder="Código, proveedor, mercancía, BL…" className="w-[260px]" />
        <FilterField icon={ListFilter} label="Flujo">
          <Select value={f.flow_type} onValueChange={set("flow_type")}>
            <SelectTrigger className="h-8 w-[160px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos los flujos</SelectItem>{TIPOS_FLUJO.map(x => <SelectItem key={x.value} value={x.value}>{x.label}</SelectItem>)}</SelectContent>
          </Select>
        </FilterField>
        <FilterField icon={ListFilter} label="Estado">
          <Select value={f.status} onValueChange={set("status")}>
            <SelectTrigger className="h-8 w-[180px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos los estados</SelectItem>{TODOS_ESTADOS_OPERACION.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
        </FilterField>
        <FilterField icon={User} label="Comercial">
          <Select value={f.comercial} onValueChange={set("comercial")}>
            <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos</SelectItem>{comerciales.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </FilterField>
        <FilterField icon={ListFilter} label="Empresa">
          <Select value={f.company} onValueChange={set("company")}>
            <SelectTrigger className="h-8 w-[120px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas</SelectItem>{EMPRESAS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </FilterField>
        <FilterField icon={Anchor} label="Semáforo de Mariel">
          <Select value={f.port_alert} onValueChange={set("port_alert")}>
            <SelectTrigger className="h-8 w-[170px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos</SelectItem>{Object.entries(PORT_ALERTS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
          </Select>
        </FilterField>
      </FilterBar>

      {rows.length === 0 ? (
        <Card className="space-y-2 p-12 text-center">
          <Ship size={26} className="mx-auto text-muted-foreground opacity-60" />
          <p className="text-sm font-medium">{hayFiltros ? "Sin resultados" : "Aún no hay operaciones"}</p>
          <p className="text-xs text-muted-foreground">{hayFiltros ? "Prueba con otros filtros." : "El servidor no devolvió ninguna operación. Las antiguas se cargan con la migración del histórico de la hoja; las nuevas nacen al aprobar una oferta."}</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="max-h-[calc(100vh-18rem)] min-h-[320px] overflow-auto">
            <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  {cols.map(c => (
                    <th key={c.id} style={{ ...cellStyle(c), zIndex: fijar && c.id in pinLeft ? 30 : 20 }}
                      className={`sticky top-0 h-11 whitespace-nowrap border-b border-border bg-muted px-4 text-left text-xs font-semibold text-muted-foreground ${c.th ?? ""} ${c.id === lastPinned ? "border-r" : ""}`}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(o => (
                  <tr key={o.id} className="group cursor-pointer" onClick={() => navigate(`/procurement/OperationDetail/${o.id}`)}>
                    {cols.map(c => (
                      <td key={c.id} style={cellStyle(c)}
                        className={`border-b border-border/60 px-4 py-3.5 align-middle leading-snug ${c.trunc ? "truncate" : "whitespace-nowrap"} ${c.td ?? ""} ${fijar && c.id in pinLeft ? "bg-card group-hover:bg-muted" : "group-hover:bg-muted/50"} ${c.id === lastPinned ? "border-r" : ""}`}>
                        {c.cell(o)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
