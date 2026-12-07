import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import SearchSelect from "@/components/common/SearchSelect";
import { useInactiveSuppliers } from "@/hooks/useInactiveSuppliers";
import { mergePending } from "@/lib/pendingFields";
import { Search, Package, CalendarDays, ChevronRight, FileSpreadsheet, X, Clock } from "lucide-react";
import { format, differenceInCalendarDays, parseISO } from "date-fns";
import { es } from "date-fns/locale";

const STATUS_LABELS = {
  draft: "Borrador", imported: "Importado", partially_matched: "Asoc. parcial", fully_matched: "Asociado",
  ordered: "Con pedido", expired: "Vencido", archived: "Archivado",
};
const STATUS_STYLE = {
  draft:             "bg-muted-foreground/10 text-foreground border-border/30",
  imported:          "bg-info/10 text-info border-info/30",
  partially_matched: "bg-warning/10 text-warning border-warning/30",
  fully_matched:     "bg-success/10 text-success border-success/30",
  ordered:           "bg-primary/10 text-primary border-primary/30",
  expired:           "bg-destructive/10 text-destructive border-destructive/30",
  archived:          "bg-muted text-muted-foreground border-border",
};
const fmt = (d) => { try { return format(new Date(d), "dd MMM yyyy", { locale: es }); } catch { return d; } };
const createdOf = (o) => o.created_at ?? o.created_date ?? o.valid_from ?? "";
const sel = "h-9 text-sm border border-input rounded-lg px-2.5 bg-background";
const iniciales = (n) => String(n ?? "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?";

// vigencia de un catálogo: vencido / por vencer (≤ 7 días) / vigente / sin fecha
function vigenciaDe(o, hoy) {
  if (!o.valid_until) return { k: "sin", txt: "Sin fecha de vencimiento", barra: "bg-muted-foreground/60", chip: "text-muted-foreground" };
  const d = differenceInCalendarDays(parseISO(String(o.valid_until).slice(0, 10)), hoy);
  if (d < 0) return { k: "vencida", txt: `Venció hace ${-d} día${d === -1 ? "" : "s"}`, barra: "bg-destructive", chip: "text-destructive" };
  if (d <= 7) return { k: "porvencer", txt: d === 0 ? "Vence hoy" : `Vence en ${d} día${d === 1 ? "" : "s"}`, barra: "bg-warning", chip: "text-warning" };
  return { k: "vigente", txt: `Vence en ${d} días`, barra: "bg-success", chip: "text-success" };
}

/** Vista «Catálogos»: los catálogos (listas de precios) de todos los proveedores, con resumen clicable y filtros. */
export default function AllOffersTab() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [prov, setProv] = useState("");
  const [estado, setEstado] = useState("");
  const [comercial, setComercial] = useState("");
  const [vig, setVig] = useState("");             // "" | "vigente" | "porvencer" | "vencida"
  const [verInactivos, setVerInactivos] = useState(false);   // catálogos de proveedores desactivados
  const { hayInactivos, isInactiveOffer } = useInactiveSuppliers();
  const hoy = useMemo(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }, []);

  const { data: todasRaw = [], isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["supplier-offers"],
    queryFn: () => base44.entities.SupplierOffer.list("-created_date", 500),
  });
  // campos pendientes de admitir por el servidor: los guardados en este navegador
  const todas = useMemo(() => todasRaw.map(o => mergePending("SupplierOffer", o)), [todasRaw, dataUpdatedAt]);
  // comercial de cada catálogo = el comercial asignado a su proveedor
  const { data: proveedoresData = [] } = useQuery({ queryKey: ["suppliers"], queryFn: () => base44.entities.Supplier.list("name", 500) });
  const comercialDe = useMemo(() => {
    const m = new Map(proveedoresData.map(p => [p.id, p.comercial]));
    const n = new Map(proveedoresData.map(p => [p.name, p.comercial]));
    return (o) => (o.supplier_id && m.get(o.supplier_id)) || n.get(o.supplier_name) || "";
  }, [proveedoresData]);
  const comerciales = useMemo(() => [...new Set(todas.map(comercialDe).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [todas, comercialDe]);
  const ocultas = useMemo(() => todas.filter(isInactiveOffer).length, [todas, isInactiveOffer]);
  const all = useMemo(() => (verInactivos ? todas : todas.filter(o => !isInactiveOffer(o))), [todas, verInactivos, isInactiveOffer]);

  const enriquecidas = useMemo(() => all.map(o => ({ o, v: vigenciaDe(o, hoy) })), [all, hoy]);
  const proveedores = useMemo(
    () => [...new Set(all.map(o => o.supplier_name).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [all]);

  const cuentas = useMemo(() => ({
    total: enriquecidas.length,
    vigente: enriquecidas.filter(x => x.v.k === "vigente" || x.v.k === "sin").length,
    porvencer: enriquecidas.filter(x => x.v.k === "porvencer").length,
    vencida: enriquecidas.filter(x => x.v.k === "vencida").length,
    pedido: enriquecidas.filter(x => x.o.status === "ordered").length,
  }), [enriquecidas]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return enriquecidas
      .filter(({ o }) => !prov || o.supplier_name === prov)
      .filter(({ o }) => !estado || o.status === estado)
      .filter(({ o }) => !comercial || comercialDe(o) === comercial)
      .filter(({ v }) => !vig || (vig === "vigente" ? (v.k === "vigente" || v.k === "sin") : v.k === vig))
      .filter(({ o }) => !t || `${o.offer_name ?? ""} ${o.supplier_name ?? ""}`.toLowerCase().includes(t))
      .sort((a, b) => String(createdOf(b.o)).localeCompare(String(createdOf(a.o))));
  }, [enriquecidas, q, prov, estado, comercial, vig, comercialDe]);

  // Solo los estados que tienen algún catálogo; la vigencia (vencido/por vencer) se filtra con los recuadros de arriba
  const estados = useMemo(() => {
    const presentes = new Set(all.map(o => o.status).filter(Boolean));
    return Object.entries(STATUS_LABELS).filter(([k]) => k !== "expired" && presentes.has(k));
  }, [all]);

  const hayFiltros = q || prov || estado || comercial || vig;
  const limpiar = () => { setQ(""); setProv(""); setEstado(""); setComercial(""); setVig(""); };

  const tiles = [
    { k: "", label: "Todos", n: cuentas.total, cls: "text-foreground" },
    { k: "vigente", label: "Vigentes", n: cuentas.vigente, cls: "text-success" },
    { k: "porvencer", label: "Por vencer (7 días)", n: cuentas.porvencer, cls: "text-warning" },
    { k: "vencida", label: "Vencidos", n: cuentas.vencida, cls: "text-destructive" },
  ];

  return (
    <div className="space-y-4">
      {/* Resumen: cada recuadro filtra por vigencia */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map(t => (
          <button key={t.label} type="button" onClick={() => setVig(vig === t.k ? "" : t.k)}
            className={`text-left rounded-xl border bg-card px-4 py-3 transition-all hover:-translate-y-0.5 hover:shadow-md ${vig === t.k ? "border-primary ring-1 ring-primary/40" : "border-border"}`}>
            <p className={`text-2xl font-bold leading-none ${t.cls}`}>{t.n}</p>
            <p className="text-xs text-muted-foreground mt-1.5">{t.label}</p>
          </button>
        ))}
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9 h-9 rounded-lg" placeholder="Buscar por catálogo o proveedor…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <SearchSelect className="w-60" size="md" value={prov} onChange={setProv} options={proveedores} allValue="" allLabel="Todos los proveedores" placeholder="Buscar proveedor…" />
        <select className={sel} value={estado} onChange={e => setEstado(e.target.value)}>
          <option value="">Todos los estados</option>
          {estados.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {comerciales.length > 0 && (
          <select className={sel} value={comercial} onChange={e => setComercial(e.target.value)} title="Comercial del proveedor">
            <option value="">Todos los comerciales</option>
            {comerciales.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        {hayInactivos && ocultas > 0 && (
          <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none rounded-md border border-border px-2.5 h-9" title="Los catálogos de proveedores desactivados no se muestran por defecto">
            <input type="checkbox" className="rounded" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} />
            Incluir proveedores inactivos ({ocultas})
          </label>
        )}
        {hayFiltros && (
          <button className="inline-flex items-center gap-1 text-xs text-primary hover:underline" onClick={limpiar}><X size={12} /> Quitar filtros</button>
        )}
      </div>

      <p className="text-xs text-muted-foreground px-1">{list.length} catálogo{list.length === 1 ? "" : "s"}{hayFiltros ? " con estos filtros" : ""}</p>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {isLoading ? Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
          : list.length === 0 ? (
            <div className="xl:col-span-2 rounded-xl border border-dashed border-border py-14 text-center text-muted-foreground space-y-2">
              <FileSpreadsheet size={32} className="mx-auto opacity-30" />
              <p className="text-sm">{hayFiltros ? "Ningún catálogo cumple estos filtros." : "Todavía no hay catálogos registrados."}</p>
            </div>
          ) : list.map(({ o, v }) => (
            <button key={o.id} onClick={() => navigate(`/procurement/SupplierOfferDetail/${o.id}`)}
              className="group relative text-left rounded-xl border border-border bg-card overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-lg hover:border-primary/40">
              <span className={`absolute left-0 top-0 bottom-0 w-1 ${v.barra}`} />
              <div className="flex items-center gap-3 pl-5 pr-4 py-3.5">
                <div className="h-10 w-10 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold">{iniciales(o.supplier_name)}</div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm leading-snug truncate group-hover:text-primary transition-colors">{o.offer_name}</p>
                      <p className="text-xs text-muted-foreground truncate">{o.supplier_name}</p>
                    </div>
                    <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_STYLE[o.status] ?? STATUS_STYLE.archived}`}>{STATUS_LABELS[o.status] ?? o.status}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><Package size={12} /> {o.valid_rows || 0} producto{(o.valid_rows || 0) === 1 ? "" : "s"}</span>
                    <span className="inline-flex items-center gap-1"><CalendarDays size={12} /> {o.valid_from ? fmt(o.valid_from) : "sin fecha"}{o.valid_until ? ` → ${fmt(o.valid_until)}` : ""}</span>
                    <span className={`inline-flex items-center gap-1 font-medium ${v.chip}`}><Clock size={12} /> {v.txt}</span>
                  </div>
                </div>
                <ChevronRight size={16} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          ))}
      </div>
    </div>
  );
}
