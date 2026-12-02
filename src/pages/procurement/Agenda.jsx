import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { CalendarDays, Building2, PhoneCall, CreditCard, User, Phone, AlertTriangle, ArrowRight, Info, FileSpreadsheet, Ship, Anchor, CalendarClock } from "lucide-react";
import { listServerAgendaEvents } from "@/api/commercialClient";
import { format, differenceInCalendarDays, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { SUPPLIERS_AGENDA_KEY } from "@/hooks/useReabAvisos";

// Motivo del contacto: del servidor (next_contact_reason) o, mientras no exista allí, el guardado en este navegador
const motivoContacto = (s) => { if (s?.next_contact_reason) return s.next_contact_reason; try { return JSON.parse(localStorage.getItem("reab_supplier_contact_reasons") || "{}")[s?.id] || ""; } catch { return ""; } };

const PAYMENT_DONE_STATUSES = ["pagado", "salio_origen", "en_camino", "llego_destino", "liberado_aduana", "recibido", "parcialmente_recibido", "cancelado"];

const EVENT_CONFIG = {
  contacto_programado: { label: "Próximo contacto",   dot: "var(--info-text)", icon: Building2 },
  contacto_realizado:  { label: "Contacto realizado", dot: "var(--success-text)", icon: PhoneCall },
  pago:                { label: "Pagar pedido",       dot: "var(--primary-text)", icon: CreditCard },
  // Los calcula el servidor (GET /agenda/events)
  oferta_por_vencer:     { label: "Catálogo por vencer",       dot: "var(--warning-text)", icon: FileSpreadsheet },
  oferta_vencida:        { label: "Catálogo vencido",          dot: "var(--destructive-text)", icon: FileSpreadsheet },
  eta_vencida:           { label: "ETA vencida",             dot: "var(--destructive-text)", icon: CalendarClock },
  pago_pendiente:        { label: "Pago de operación",       dot: "var(--primary-text)", icon: CreditCard },
  extraccion_pendiente:  { label: "Extraer de Mariel",       dot: "var(--warning-text)", icon: Anchor },
  devolucion_contenedor: { label: "Devolver contenedor",     dot: "var(--warning-text)", icon: Ship },
};
const DEFAULT_CFG = { label: "Evento", dot: "var(--muted-foreground)", icon: CalendarClock };
// Grupo de filtro de cada evento (los del cliente son su propio grupo)
const groupOf = (type) => (/^oferta/.test(type) ? "ofertas" : ["eta_vencida", "pago_pendiente", "extraccion_pendiente", "devolucion_contenedor"].includes(type) ? "operaciones" : type);

const FILTERS = [
  { id: "todos",               label: "Todos" },
  { id: "contacto_programado", label: "Próximos contactos" },
  { id: "pago",                label: "Pagos pendientes" },
  { id: "ofertas",             label: "Catálogos" },
  { id: "operaciones",        label: "Operaciones" },
  { id: "contacto_realizado",  label: "Contactos realizados" },
];

const dayLabel = (diff) => {
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff === -1) return "Ayer";
  if (diff > 1) return `En ${diff} días`;
  return `Hace ${-diff} días`;
};

export default function Agenda() {
  const { getOwnerFilter, isLoading: loadingUser } = useProcurementUser();
  const [filter, setFilter] = useState("todos");

  const { data: suppliers = [] } = useQuery({
    queryKey: SUPPLIERS_AGENDA_KEY,   // empieza por ["suppliers"]: al editar un proveedor en Proveedores se invalida sola
    queryFn:  () => base44.entities.Supplier.list("name", 1000),
    staleTime: 30 * 1000,
    refetchOnMount: "always",
  });
  const { data: supplierContacts = [] } = useQuery({
    queryKey: ["supplier-contacts"],
    queryFn:  () => base44.entities.SupplierContact.list("-contact_date", 2000),
    staleTime: 2 * 60 * 1000,
  });
  const ownerFilter = getOwnerFilter();
  const { data: orders = [] } = useQuery({
    queryKey: ["purchase-orders-agenda", ownerFilter],
    queryFn: () => ownerFilter
      ? base44.entities.PurchaseOrder.filter(ownerFilter, "-created_date", 500)
      : base44.entities.PurchaseOrder.list("-created_date", 500),
    enabled: !loadingUser,
  });

  const { data: serverEvents = [] } = useQuery({
    queryKey: ["agenda-server-events"],
    queryFn: () => listServerAgendaEvents({ to: format(new Date(Date.now() + 60 * 864e5), "yyyy-MM-dd") }),
    staleTime: 2 * 60 * 1000, retry: false, meta: { silent: true },
  });

  const today = format(new Date(), "yyyy-MM-dd");
  const supplierById = useMemo(() => new Map(suppliers.map(s => [s.id, s])), [suppliers]);
  const supplierByName = useMemo(() => new Map(suppliers.map(s => [s.name, s])), [suppliers]);

  // Lista plana de eventos con fecha
  const events = useMemo(() => {
    const list = [];
    suppliers.forEach(s => {
      if (s.is_active === false || !s.next_contact_date) return;
      list.push({
        type: "contacto_programado", date: s.next_contact_date.slice(0, 10), title: s.name, link: "/procurement/Suppliers",
        details: [
          motivoContacto(s) && { icon: Info, text: `Motivo: ${motivoContacto(s)}` },
          s.contact_name && { icon: User, text: `${s.contact_name}${s.cargo_1 ? ` · ${s.cargo_1}` : ""}` },
          s.telefono_1 && { icon: Phone, text: s.telefono_1 },
          s.comercial && { icon: User, text: `Comercial: ${s.comercial}` },
        ].filter(Boolean),
      });
    });
    supplierContacts.forEach(c => {
      if (!c.contact_date) return;
      const s = supplierById.get(c.supplier_id) ?? supplierByName.get(c.supplier_name);
      list.push({
        type: "contacto_realizado", date: c.contact_date.slice(0, 10), title: c.supplier_name || s?.name || "Proveedor", link: "/procurement/Suppliers",
        details: [
          c.contacted_by && { icon: User, text: `Contactó: ${c.contacted_by}` },
          c.notes && { icon: PhoneCall, text: c.notes },
        ].filter(Boolean),
      });
    });
    orders.forEach(o => {
      if (!o.fecha_limite_pago || PAYMENT_DONE_STATUSES.includes(o.status)) return;
      list.push({
        type: "pago", date: o.fecha_limite_pago.slice(0, 10), title: `Pedido #${o.id.slice(-6).toUpperCase()} · ${o.supplier_name}`,
        link: `/procurement/PurchaseOrderDetail/${o.id}`,
        details: [
          { icon: CreditCard, text: `${o.currency || "USD"} ${(o.total_amount || 0).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · estado: ${(o.status || "").replace(/_/g, " ")}` },
        ],
      });
    });
    // Los contactos programados ya salen de los proveedores (con su motivo); del servidor se toma lo demás
    serverEvents.filter(e => e.type && e.type !== "contacto_programado").forEach(e => list.push({
      type: e.type, date: e.date, title: e.title, link: e.link || "/procurement/Operations",
      details: e.detail ? [{ icon: Info, text: e.detail }] : [],
    }));
    return list.map(e => ({ ...e, group: groupOf(e.type) }));
  }, [suppliers, supplierContacts, orders, supplierById, supplierByName, serverEvents]);

  // Qué se muestra: atrasados y próximos (contactos programados y pagos), y los contactos ya realizados (últimos 30 días)
  const grupos = useMemo(() => {
    const min30 = format(new Date(Date.now() - 30 * 864e5), "yyyy-MM-dd");
    const visibles = events
      .filter(e => filter === "todos" || e.type === filter || e.group === filter)
      .filter(e => e.type === "contacto_realizado" && filter === "todos" ? e.date >= min30 : true);
    const byDate = new Map();
    visibles.forEach(e => { if (!byDate.has(e.date)) byDate.set(e.date, []); byDate.get(e.date).push(e); });
    const dates = [...byDate.keys()];
    const pendientes = dates.filter(d => d >= today && byDate.get(d).some(e => e.type !== "contacto_realizado")).sort();
    const atrasados = dates.filter(d => d < today && byDate.get(d).some(e => e.type !== "contacto_realizado")).sort();
    const pasados = dates.filter(d => byDate.get(d).some(e => e.type === "contacto_realizado")).sort().reverse();
    return {
      atrasados: atrasados.map(d => [d, byDate.get(d).filter(e => e.type !== "contacto_realizado")]),
      proximos: pendientes.map(d => [d, byDate.get(d).filter(e => e.type !== "contacto_realizado")]),
      realizados: pasados.map(d => [d, byDate.get(d).filter(e => e.type === "contacto_realizado")]).filter(([, l]) => l.length),
    };
  }, [events, filter, today]);

  const counts = useMemo(() => {
    const c = { todos: 0, contacto_programado: 0, pago: 0, ofertas: 0, operaciones: 0, contacto_realizado: 0 };
    events.forEach(e => { c[e.group] = (c[e.group] ?? 0) + 1; if (e.type !== "contacto_realizado") c.todos++; });
    return c;
  }, [events]);

  const DayBlock = ({ date, list, tone }) => {
    const d = parseISO(date);
    const diff = differenceInCalendarDays(d, new Date());
    return (
      <div className="space-y-2">
        <div className="flex items-baseline gap-2">
          <h3 className={`text-sm font-bold ${tone === "late" ? "text-destructive" : ""}`}>{dayLabel(diff)}</h3>
          <span className="text-xs text-muted-foreground capitalize">{format(d, "EEEE d 'de' MMMM yyyy", { locale: es })}</span>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          {list.map((e, i) => {
            const cfg = EVENT_CONFIG[e.type] ?? DEFAULT_CFG; const Icon = cfg.icon;
            return (
              <Link key={i} to={e.link || "/procurement/Agenda"} className={`group rounded-lg border px-3 py-2.5 hover:bg-muted/40 transition-colors flex gap-3 ${tone === "late" ? "border-destructive/40 bg-destructive/5" : "border-border/60"}`}>
                <div className="mt-0.5 h-8 w-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${cfg.dot}20` }}>
                  <Icon size={15} style={{ color: cfg.dot }} />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: cfg.dot }}>{cfg.label}</p>
                  <p className="text-sm font-semibold truncate group-hover:text-primary transition-colors">{e.title}</p>
                  {e.details.map((x, j) => (
                    <p key={j} className="text-[11px] text-muted-foreground flex items-start gap-1.5"><x.icon size={11} className="mt-0.5 shrink-0" /><span className="break-words">{x.text}</span></p>
                  ))}
                </div>
                <ArrowRight size={14} className="text-muted-foreground/40 group-hover:text-primary self-center shrink-0" />
              </Link>
            );
          })}
        </div>
      </div>
    );
  };

  const vacio = !grupos.atrasados.length && !grupos.proximos.length && !grupos.realizados.length;

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1100px] mx-auto">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center"><CalendarDays size={18} className="text-primary" /></div>
        <div>
          <h1 className="text-xl font-bold">Agenda de Reabastecimiento</h1>
          <p className="text-xs text-muted-foreground">Qué tienes que hacer y cuándo: contactos, pagos, catálogos y operaciones</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(f => (
          <button key={f.id} onClick={() => setFilter(f.id)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${filter === f.id ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:text-foreground"}`}>
            {f.label} <span className="opacity-70 tabular-nums">· {counts[f.id]}</span>
          </button>
        ))}
      </div>

      {vacio ? (
        <Card className="p-12 text-center text-muted-foreground space-y-2">
          <CalendarDays size={30} className="mx-auto opacity-30" />
          <p className="text-sm">No tienes eventos en la agenda.</p>
        </Card>
      ) : (
        <>
          {grupos.atrasados.length > 0 && (
            <section className="space-y-4">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-destructive"><AlertTriangle size={13} /> Atrasados</h2>
              {grupos.atrasados.map(([d, l]) => <DayBlock key={d} date={d} list={l} tone="late" />)}
            </section>
          )}
          {grupos.proximos.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Próximos eventos</h2>
              {grupos.proximos.map(([d, l]) => <DayBlock key={d} date={d} list={l} />)}
            </section>
          )}
          {grupos.realizados.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Contactos realizados{filter === "todos" ? " (últimos 30 días)" : ""}</h2>
              {grupos.realizados.map(([d, l]) => <DayBlock key={d} date={d} list={l} />)}
            </section>
          )}
        </>
      )}
    </div>
  );
}
