import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X, Calendar, Loader2, Package, BarChart3, Store, Truck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { fetchRdpSalesForAlmacenes, fetchRdpSalesForProduct, fetchVdLatestForCode, fetchVdLatestForDateRange } from "@/api/elineasApiClient";
import { extractAlmacenKey } from "@/api/salesIndicesClient";

const iso = (d) => d.toISOString().slice(0, 10);
const fmtN = (v, d = 0) => Number(v ?? 0).toLocaleString("es", { maximumFractionDigits: d });
const fmtDay = (s) => { try { return new Date(`${s}T00:00:00`).toLocaleDateString("es", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }); } catch { return s; } };
const norm = (v) => String(v ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function Kpi({ icon: Icon, label, value, sub }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <div className="flex items-center justify-between"><p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>{Icon && <Icon size={14} className="text-muted-foreground" />}</div>
      <p className="text-2xl font-bold tabular-nums mt-1">{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

/**
 * Resumen de ventas de un producto (o de los productos de tus almacenes): plataforma y venta directa en un rango de fechas.
 * productsMap: Map de productos con id_online, codigo, nombre y proveedor (almacén).
 */
export default function SalesSummary({ productsMap, selectedAlmacenes }) {
  const today = iso(new Date());
  const [from, setFrom] = useState(() => iso(new Date(Date.now() - 29 * 864e5)));
  const [to, setTo] = useState(today);
  const [source, setSource] = useState("plataforma");      // plataforma | directas (solo para la vista general)
  const [tab, setTab] = useState("producto");               // producto | dia
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);           // producto elegido

  const keys = useMemo(() => [...new Set((selectedAlmacenes ?? []).map(extractAlmacenKey).filter(Boolean))], [selectedAlmacenes]);
  const products = useMemo(() => [...productsMap.values()].filter(p => p.id_online), [productsMap]);
  const byId = useMemo(() => new Map(products.map(p => [String(p.id_online).trim(), p])), [products]);
  const byCode = useMemo(() => new Map(products.filter(p => p.codigo).map(p => [String(p.codigo).trim(), p])), [products]);
  const codes = useMemo(() => new Set(byCode.keys()), [byCode]);

  const suggestions = useMemo(() => {
    const t = norm(q).trim();
    if (!t) return [];
    return products.filter(p => norm(`${p.nombre} ${p.codigo} ${p.id_online}`).includes(t)).slice(0, 8);
  }, [q, products]);

  const valid = from && to && from <= to;
  const code = selected ? String(selected.codigo ?? "").trim() : "";
  const idTienda = selected ? String(selected.id_online).trim() : "";
  const prodKey = selected ? (extractAlmacenKey(selected.proveedor) ?? keys[0]) : null;

  // ── Datos ──
  const platQ = useQuery({
    queryKey: ["ss-plat", selected ? `p:${idTienda}:${prodKey}` : `a:${keys.join(",")}`, from, to],
    queryFn: () => selected ? fetchRdpSalesForProduct(idTienda, prodKey, from).then(r => r.filter(x => String(x.reportDate ?? "").slice(0, 10) <= to))
                            : fetchRdpSalesForAlmacenes(keys, from, to),
    enabled: valid && (selected ? !!prodKey : (source === "plataforma" && keys.length > 0)),
    staleTime: 5 * 60 * 1000, retry: false,
  });
  const vdQ = useQuery({
    queryKey: ["ss-vd", selected ? `c:${code}` : "all", from, to],
    queryFn: () => selected ? fetchVdLatestForCode(code, from).then(r => r.filter(x => String(x.sellDate ?? "").slice(0, 10) <= to))
                            : fetchVdLatestForDateRange(from, to),
    enabled: valid && (selected ? !!code : source === "directas"),
    staleTime: 5 * 60 * 1000, retry: false,
  });

  // Filas comunes: { date, qty, importe, key, nombre, codigo, kind }
  const plat = useMemo(() => (platQ.data ?? []).map(r => {
    const p = byId.get(String(r.idTienda ?? "").trim());
    return { date: String(r.reportDate).slice(0, 10), qty: parseFloat(r.cantidad) || 0, importe: null, key: String(r.idTienda), nombre: p?.nombre ?? r.nombre ?? `Producto ${r.idTienda}`, codigo: p?.codigo ?? r.codigo ?? "", kind: "plataforma" };
  }).filter(r => r.qty > 0), [platQ.data, byId]);
  const vd = useMemo(() => (vdQ.data ?? []).filter(r => selected || codes.size === 0 || codes.has(String(r.codigo ?? "").trim())).map(r => {
    const p = byCode.get(String(r.codigo ?? "").trim());
    return { date: String(r.sellDate).slice(0, 10), qty: parseFloat(r.quantity) || 0, importe: parseFloat(r.finalPrice) || 0, key: String(p?.id_online ?? r.codigo), nombre: p?.nombre ?? String(r.codigo), codigo: String(r.codigo ?? ""), kind: "directas" };
  }).filter(r => r.qty > 0), [vdQ.data, byCode, codes, selected]);

  const rows = selected ? [...plat, ...vd] : (source === "plataforma" ? plat : vd);
  const loading = selected ? (platQ.isFetching || vdQ.isFetching) : (source === "plataforma" ? platQ.isFetching : vdQ.isFetching);
  const error = platQ.error || vdQ.error;

  const totalQty = rows.reduce((s, r) => s + r.qty, 0);
  const totalImporte = vd.reduce((s, r) => s + r.importe, 0);
  const days = useMemo(() => {
    const m = new Map();
    rows.forEach(r => { const e = m.get(r.date) ?? { date: r.date, plat: 0, vd: 0, importe: 0 }; if (r.kind === "plataforma") e.plat += r.qty; else { e.vd += r.qty; e.importe += r.importe; } m.set(r.date, e); });
    return [...m.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [rows]);
  const productsAgg = useMemo(() => {
    const m = new Map();
    rows.forEach(r => { const e = m.get(r.key) ?? { key: r.key, nombre: r.nombre, codigo: r.codigo, qty: 0, importe: 0, days: new Set() }; e.qty += r.qty; e.importe += r.importe; e.days.add(r.date); m.set(r.key, e); });
    return [...m.values()].sort((a, b) => b.qty - a.qty);
  }, [rows]);

  const pick = (p) => { setSelected(p); setQ(""); setOpen(false); setTab("dia"); };
  const clear = () => { setSelected(null); setTab("producto"); };
  const platTotal = plat.reduce((s, r) => s + r.qty, 0), vdTotal = vd.reduce((s, r) => s + r.qty, 0);

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <Calendar size={13} className="text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Desde</span>
          <Input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} className="h-8 text-xs w-[140px]" />
          <span className="text-xs text-muted-foreground">Hasta</span>
          <Input type="date" value={to} min={from} max={today} onChange={e => setTo(e.target.value)} className="h-8 text-xs w-[140px]" />
        </div>
        {!selected && (
          <div className="flex rounded-md border border-border overflow-hidden text-xs">
            {[["plataforma", "Plataforma"], ["directas", "Ventas directas"]].map(([id, label]) => (
              <button key={id} onClick={() => setSource(id)} className={`px-3 py-1.5 font-medium ${source === id ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"}`}>{label}</button>
            ))}
          </div>
        )}
        {selected && (
          <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-1.5 text-xs">
            <Package size={13} className="text-primary" />
            <span className="font-semibold truncate max-w-[320px]">{selected.nombre}</span>
            <span className="text-muted-foreground font-mono">{selected.codigo}</span>
            <button onClick={clear} title="Quitar producto" className="text-muted-foreground hover:text-destructive"><X size={13} /></button>
          </div>
        )}
        {loading && <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 size={13} className="animate-spin" /> Cargando ventas… {!selected && "puede tardar un poco"}</span>}
      </div>

      {!valid && <p className="text-xs text-destructive">La fecha «desde» debe ser anterior o igual a «hasta».</p>}
      {!selected && keys.length === 0 && source === "plataforma" && <p className="text-xs text-muted-foreground">Elige tus almacenes arriba para ver las ventas de plataforma de sus productos.</p>}
      {error && <p className="text-xs text-destructive rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">No se pudieron cargar las ventas: {error.message}</p>}
      {!selected && source === "directas" && <p className="text-[11px] text-muted-foreground">Las ventas directas se muestran solo de los productos de tus almacenes.</p>}

      {/* Cifras */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {selected ? (
          <>
            <Kpi icon={Store} label="Plataforma" value={fmtN(platTotal)} sub="unidades vendidas" />
            <Kpi icon={Truck} label="Venta directa" value={fmtN(vdTotal)} sub="unidades vendidas" />
            <Kpi icon={BarChart3} label="Total" value={fmtN(totalQty)} sub={`${days.length} día(s) con ventas`} />
            <Kpi label="Importe venta directa" value={`$${fmtN(totalImporte, 2)}`} />
          </>
        ) : (
          <>
            <Kpi icon={BarChart3} label="Unidades" value={fmtN(totalQty)} />
            <Kpi icon={Package} label="Productos con ventas" value={fmtN(productsAgg.length)} />
            <Kpi icon={Calendar} label="Días con ventas" value={fmtN(days.length)} />
            {source === "directas" ? <Kpi label="Importe" value={`$${fmtN(totalImporte, 2)}`} /> : <Kpi label="Promedio por día" value={days.length ? fmtN(Math.ceil(totalQty / days.length)) : "—"} sub="aprox., de los días con ventas" />}
          </>
        )}
      </div>

      {/* Tablas */}
      <div className="flex flex-wrap items-center gap-3">
      <div className="flex rounded-md border border-border overflow-hidden text-xs ">
        {[["producto", "Por producto"], ["dia", "Por día"]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`px-3 py-1.5 font-medium ${tab === id ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"}`}>{label}</button>
        ))}
      </div>

      {/* Buscador de producto */}
      <div className="relative w-full sm:w-[320px]">
        <Search size={13} className="absolute left-2.5 top-2.5 text-muted-foreground" />
        <Input value={q} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Buscar producto por nombre, código o ID…" className="h-8 pl-8 text-xs" />
        {open && suggestions.length > 0 && (
          <div className="absolute z-30 mt-1 w-full rounded-lg border border-border bg-popover shadow-lg overflow-hidden">
            {suggestions.map(p => (
              <button key={p.id_online} type="button" onMouseDown={() => pick(p)} className="w-full text-left px-3 py-2 hover:bg-muted/60 border-b border-border/50 last:border-0">
                <p className="text-sm font-medium truncate">{p.nombre}</p>
                <p className="text-[11px] text-muted-foreground font-mono">{p.codigo} · ID {p.id_online}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      </div>

      <div className="rounded-lg border border-border overflow-auto max-h-[520px]">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-12">{loading ? "Cargando…" : "Sin ventas en el período seleccionado."}</p>
        ) : tab === "producto" ? (
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted"><tr>
              <th className="px-3 py-2 text-left font-medium">Producto</th>
              <th className="px-3 py-2 text-right font-medium">Unidades</th>
              <th className="px-3 py-2 text-right font-medium">Días con ventas</th>
              {(selected || source === "directas") && <th className="px-3 py-2 text-right font-medium">Importe (directas)</th>}
            </tr></thead>
            <tbody>
              {productsAgg.slice(0, 300).map(p => (
                <tr key={p.key} onClick={() => { const prod = byId.get(p.key) ?? byCode.get(p.codigo); if (prod) pick(prod); }} title="Clic para ver este producto" className="border-t border-border/50 hover:bg-muted/30 cursor-pointer">
                  <td className="px-3 py-2"><p className="font-medium">{p.nombre}</p><p className="text-[10px] text-muted-foreground font-mono">{p.codigo}</p></td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmtN(p.qty)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{p.days.size}</td>
                  {(selected || source === "directas") && <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{p.importe ? `$${fmtN(p.importe, 2)}` : "—"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted"><tr>
              <th className="px-3 py-2 text-left font-medium">Día</th>
              {(selected || source === "plataforma") && <th className="px-3 py-2 text-right font-medium">Plataforma</th>}
              {(selected || source === "directas") && <th className="px-3 py-2 text-right font-medium">Venta directa</th>}
              {(selected || source === "directas") && <th className="px-3 py-2 text-right font-medium">Importe (directas)</th>}
            </tr></thead>
            <tbody>
              {days.map(d => (
                <tr key={d.date} className="border-t border-border/50">
                  <td className="px-3 py-2 capitalize">{fmtDay(d.date)}</td>
                  {(selected || source === "plataforma") && <td className="px-3 py-2 text-right tabular-nums">{d.plat ? fmtN(d.plat) : "—"}</td>}
                  {(selected || source === "directas") && <td className="px-3 py-2 text-right tabular-nums">{d.vd ? fmtN(d.vd) : "—"}</td>}
                  {(selected || source === "directas") && <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{d.importe ? `$${fmtN(d.importe, 2)}` : "—"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {productsAgg.length > 300 && tab === "producto" && <p className="text-[11px] text-muted-foreground">Mostrando 300 de {productsAgg.length} productos. Busca uno arriba para ver el resto.</p>}
    </div>
  );
}
