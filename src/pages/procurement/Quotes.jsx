import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { FileSignature, Plus, Search, X, ChevronRight, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import DemoBanner from "@/components/operations/DemoBanner";
import SearchSelect from "@/components/common/SearchSelect";
import NewQuoteDialog from "@/components/quotes/NewQuoteDialog";
import { QuoteStatusBadge } from "@/components/quotes/QuoteBits";
import { listQuotes } from "@/api/quotesClient";
import { QUOTE_STATUS, QUOTE_OPEN, procurementRole } from "@/utils/quoteFlow";
import { TIPOS_FLUJO, flujoLabel } from "@/data/catalogos";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { friendlyError } from "@/utils/apiErrors";

const fmt = (d) => { try { return d ? format(parseISO(String(d).slice(0, 10)), "d MMM yyyy", { locale: es }) : "—"; } catch { return d || "—"; } };
const money = (n, c) => `${Number(n || 0).toLocaleString("es", { maximumFractionDigits: 2 })} ${c || ""}`.trim();
const selCls = "h-9 rounded-lg border border-input bg-background px-2.5 text-sm";

// Qué le toca a cada perfil (recuadro «Te toca»)
const MY_TURN = { analista: ["pendiente_ic"], revisor: ["pendiente_me"], comercial: ["en_proceso", "pendiente_propuesta_comercial", "rechazado_ic", "rechazado_me"], admin: ["pendiente_ic", "pendiente_me"] };

/** Lista de OFERTAS del proveedor (respuestas a pedidos y ofertas directas), con lo que le toca revisar a cada perfil. */
export default function Quotes() {
  const navigate = useNavigate();
  const flags = useProcurementUser();
  const role = procurementRole(flags);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tile, setTile] = useState("");   // "" | mine | open | approved | closed
  const [flow, setFlow] = useState("");
  const [supplier, setSupplier] = useState("");

  const { data, isLoading, error } = useQuery({ queryKey: ["supplier-quotes"], queryFn: () => listQuotes() });
  const rows = useMemo(() => data?.rows ?? [], [data]);
  const mine = MY_TURN[role] ?? [];

  const counts = useMemo(() => ({
    mine: rows.filter(r => mine.includes(r.status)).length,
    open: rows.filter(r => QUOTE_OPEN.includes(r.status)).length,
    approved: rows.filter(r => r.status === "aprobado").length,
    closed: rows.filter(r => r.status === "desestimado").length,
  }), [rows, mine]);
  const suppliers = useMemo(() => [...new Set(rows.map(r => r.supplier_name).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [rows]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows
      .filter(r => !tile || (tile === "mine" ? mine.includes(r.status) : tile === "open" ? QUOTE_OPEN.includes(r.status) : tile === "approved" ? r.status === "aprobado" : r.status === "desestimado"))
      .filter(r => !status || r.status === status)
      .filter(r => !flow || r.flow_type === flow)
      .filter(r => !supplier || r.supplier_name === supplier)
      .filter(r => !t || [r.code, r.supplier_name, r.merchandise].some(v => String(v ?? "").toLowerCase().includes(t)));
  }, [rows, tile, status, flow, supplier, q, mine]);

  const hayFiltros = q || status || tile || flow || supplier;
  const tiles = [
    { k: "mine", label: role === "analista" ? "Por revisar (IC)" : role === "revisor" ? "Por aprobar (M/E)" : role === "comercial" ? "Te toca mover" : "En revisión", n: counts.mine, cls: "text-warning" },
    { k: "open", label: "Abiertas", n: counts.open, cls: "text-foreground" },
    { k: "approved", label: "Aprobadas", n: counts.approved, cls: "text-success" },
    { k: "closed", label: "Desestimadas", n: counts.closed, cls: "text-muted-foreground" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 md:p-6 2xl:max-w-[1800px]">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><FileSignature size={20} /></div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight">Ofertas</h1>
          <p className="text-sm text-muted-foreground">Lo que responde el proveedor a un pedido (o manda sin pedido). IC y M/E la revisan y, al aprobarse, nace la operación.</p>
        </div>
        {!flags.isAuditor && (flags.isComercial || flags.isAdmin) && (
          <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}><Plus size={15} className="mr-1.5" />Registrar oferta</Button>
        )}
      </div>

      {data?.demo && <DemoBanner what="El módulo de Ofertas" />}
      {error && <p className="text-sm text-destructive">{friendlyError(error)}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(t => (
          <button key={t.k} type="button" onClick={() => setTile(tile === t.k ? "" : t.k)}
            className={`rounded-xl border bg-card px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${tile === t.k ? "border-primary ring-1 ring-primary/40" : "border-border"}`}>
            <p className={`text-2xl font-bold leading-none ${t.cls}`}>{t.n}</p>
            <p className="mt-1.5 text-xs text-muted-foreground">{t.label}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-9 rounded-lg pl-9" placeholder="Buscar por código, proveedor o mercancía…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <SearchSelect className="w-60" size="md" value={supplier} onChange={setSupplier} options={suppliers} allValue="" allLabel="Todos los proveedores" placeholder="Buscar proveedor…" />
        <select className={selCls} value={status} onChange={e => setStatus(e.target.value)} aria-label="Estado">
          <option value="">Todos los estados</option>
          {Object.entries(QUOTE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select className={selCls} value={flow} onChange={e => setFlow(e.target.value)} aria-label="Tipo de operación">
          <option value="">Todos los tipos</option>
          {TIPOS_FLUJO.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
        {hayFiltros && <button type="button" className="inline-flex items-center gap-1 text-xs text-primary hover:underline" onClick={() => { setQ(""); setStatus(""); setTile(""); setFlow(""); setSupplier(""); }}><X size={12} />Quitar filtros</button>}
      </div>

      <p className="px-1 text-xs text-muted-foreground">{list.length} oferta{list.length === 1 ? "" : "s"}{hayFiltros ? " con estos filtros" : ""}</p>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {isLoading ? Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
          : list.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-14 text-center text-muted-foreground xl:col-span-2">
              <FileSignature size={32} className="mx-auto opacity-30" />
              <p className="mt-2 text-sm">{hayFiltros ? "Ninguna oferta cumple estos filtros." : "Todavía no hay ofertas. Regístrala desde un pedido enviado o con «Registrar oferta»."}</p>
            </div>
          ) : list.map(r => (
            <button key={r.id} type="button" onClick={() => navigate(`/procurement/QuoteDetail/${r.id}`)}
              className="group rounded-xl border border-border bg-card px-4 py-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold"><span className="font-mono">{r.code}</span><span className="truncate font-normal text-muted-foreground">{r.supplier_name}</span></p>
                  <p className="truncate text-xs text-muted-foreground">{r.merchandise || "Sin mercancía"} · {flujoLabel(r.flow_type)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5"><QuoteStatusBadge status={r.status} /><ChevronRight size={16} className="text-muted-foreground transition-transform group-hover:translate-x-0.5" /></div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {!Number(r.total_amount) && !r.items_count
                  ? <span className="italic">Sin líneas ni importe</span>
                  : <><span className="font-medium tabular-nums text-foreground">{money(r.total_amount, r.currency)}</span>
                    {r.items_count != null && <span>{r.items_count} línea{r.items_count === 1 ? "" : "s"}</span>}</>}
                <span>Presentada {fmt(r.received_date)}</span>
                {r.purchase_order_id ? <span className="inline-flex items-center gap-1"><ClipboardList size={11} />Pedido #{String(r.purchase_order_id).slice(-6).toUpperCase()}</span> : <span>Directa</span>}
                {r.example && <span className="rounded border border-warning/40 px-1.5 text-[10px] text-warning">Ejemplo</span>}
              </div>
            </button>
          ))}
      </div>

      <NewQuoteDialog open={creating} onClose={() => setCreating(false)} onCreated={(qt) => navigate(`/procurement/QuoteDetail/${qt.id}`)} />
    </div>
  );
}
