import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { Activity, BarChart3, Truck, History, Copy, Check, Tag, Scale, Warehouse } from "lucide-react";
import { WarehouseBreakdownSection } from "@/components/product/WarehouseBreakdown";
import CompetitorPricesBody from "@/components/product/CompetitorPricesBody";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import ImageGallery from "@/components/common/ImageGallery";
import { base44 } from "@/api/base44Client";
import { fetchSalesHistory, daysAgo } from "@/api/productHistoryClient";
import { fetchVdLatestForCode, fetchVdPricesByIdTienda } from "@/api/elineasApiClient";
import { extractAlmacenKey } from "@/api/salesIndicesClient";
import { diasSinVender, textoUltimaVenta, esEsporadico, quiebreMesAnterior, tendencia, TENDENCIA_ICONO, TENDENCIA_CLASE } from "@/utils/ventasMes";
import { getEstadoStock, STOCK_DEFICIT_DAYS, STOCK_EXCESO_DAYS } from "@/utils/stockStatus";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const fmtMes = (ym) => `${MESES[parseInt(ym.slice(5, 7), 10) - 1]} ${ym.slice(2, 4)}`;
const fmtFecha = (iso) => { try { return new Date(iso).toLocaleDateString("es", { day: "2-digit", month: "short", year: "numeric" }); } catch { return iso; } };
const num = (v, d = 0) => (v == null || isNaN(v) ? "—" : Number(v).toLocaleString("es", { maximumFractionDigits: d }));
const hace = (iso) => { if (!iso) return null; const d = daysAgo(iso); return d === 0 ? "hoy" : `hace ${d} ${d === 1 ? "día" : "días"}`; };

const ESTADO = {
  AGOTADO:     { label: "Agotado",           cls: "bg-destructive/10 text-destructive border-destructive/30", txt: "No hay existencia en el almacén." },
  "DÉFICIT":   { label: "Déficit de stock",  cls: "bg-warning/10 text-warning border-warning/30",       txt: `Le quedan menos de ${STOCK_DEFICIT_DAYS} días de venta.` },
  GARANTIZADO: { label: "Stock garantizado", cls: "bg-success/10 text-success border-success/30", txt: `Cobertura entre ${STOCK_DEFICIT_DAYS} y ${STOCK_EXCESO_DAYS} días: está bien.` },
  EXCESO:      { label: "Exceso de stock",   cls: "bg-info/10 text-info border-info/30",          txt: `Le quedan más de ${STOCK_EXCESO_DAYS} días de venta.` },
  SIN_VENTAS:  { label: "Sin ventas",        cls: "bg-muted/50 text-muted-foreground border-border",           txt: "Tiene existencia pero no registra ventas." },
};

// Copia un texto al portapapeles (con alternativa para navegadores sin permiso) y avisa con un ✓ un momento
async function copiarTexto(texto) {
  try { await navigator.clipboard.writeText(texto); return true; }
  catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = texto; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); document.body.removeChild(ta); return ok;
    } catch { return false; }
  }
}
function useCopiado() {
  const [copiado, setCopiado] = useState(null);
  const copiar = async (clave, texto) => {
    if (texto == null || texto === "") return;
    if (await copiarTexto(String(texto))) { setCopiado(clave); setTimeout(() => setCopiado(c => (c === clave ? null : c)), 1500); }
  };
  return [copiado, copiar];
}
function CopyChip({ label, value, copiado, onCopy }) {
  if (value == null || value === "") return null;
  const ok = copiado;
  return (
    <button type="button" onClick={onCopy} title={ok ? "¡Copiado!" : `Copiar ${label.toLowerCase()}`}
      className="inline-flex items-center gap-1.5 text-[11px] rounded-md border border-border bg-muted/40 px-2 py-0.5 hover:border-primary/50 hover:bg-primary/5 transition-colors">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-foreground">{value}</span>
      {ok ? <Check size={11} className="text-success" /> : <Copy size={11} className="text-muted-foreground" />}
    </button>
  );
}

function Kpi({ label, value, sub, cls }) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`text-base font-bold tabular-nums ${cls ?? ""}`}>{value}</p>
      {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
    </div>
  );
}
function Section({ icon: Icon, title, children }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5"><Icon size={13} /> {title}</h3>
      {children}
    </section>
  );
}
const Empty = ({ children }) => <p className="text-xs text-muted-foreground rounded-lg border border-dashed border-border px-3 py-2">{children}</p>;

/**
 * Panel con la información de un producto enfocada en reabastecimiento (o, con variant="ventas", solo en ventas).
 * `product` acepta el producto de cualquier vista: id_online/idOnline, codigo, nombre, cantidad, reserved_qty,
 * precio, proveedor/almacenSel, suministrador, fotos, estadoAnuncio e indices.
 */
export default function ProductDetailSheet({ product, onClose, variant = "reab" }) {
  const p = product;
  const open = !!p;
  const ventas = variant === "ventas";

  const idTienda = p ? String(p.id_online ?? p.idOnline ?? p.id_tienda ?? p.idTienda ?? "") : "";
  const codigo = p?.codigo ?? "";
  const almacenKey = p ? (p.almacenKey ?? extractAlmacenKey(p.almacenSel ?? p.proveedor)) : null;
  const idx = p?.indices ?? p ?? {};
  const cantidad = p ? (Number(p.cantidad ?? p.existencia_fisica ?? 0) + Number(p.reserved_qty ?? p.stock_reserva ?? 0)) : 0;
  const prom = idx.prom_ventas_diario_mayor_0 ?? 0;
  const promTodos = idx.prom_ventas_diario_todos ?? null;
  const dias = prom > 0 ? cantidad / prom : null;
  const vm = idx.vm ?? null;   // ventas por mes (campos vm* del reporte indg_ap_sub)
  const estado = getEstadoStock(cantidad, prom);
  const est = ESTADO[estado];
  const images = useMemo(() => (p?.fotos ?? []).map(f => f?.foto ?? f).filter(Boolean), [p]);

  // Ventas por plataforma (reporte general de ventas) y ventas directas, últimos 12 meses
  const salesQ = useQuery({
    queryKey: ["pds-sales", idTienda, almacenKey],
    queryFn: () => fetchSalesHistory({ idTienda, almacenKey }, 12),
    enabled: open && !!idTienda && !!almacenKey, staleTime: 10 * 60 * 1000, retry: false,
  });
  const vdQ = useQuery({
    queryKey: ["pds-vd", codigo],
    queryFn: async () => {
      const from = new Date(); from.setMonth(from.getMonth() - 11); from.setDate(1);
      const rows = await fetchVdLatestForCode(codigo, from.toISOString().slice(0, 10));
      const byMonth = new Map(); const cur = new Date(from);
      for (let i = 0; i < 12; i++) { byMonth.set(cur.toISOString().slice(0, 7), 0); cur.setMonth(cur.getMonth() + 1); }
      let last = null, last30 = 0, last90 = 0, total = 0; const days = {};
      const lim = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
      const lim90 = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
      for (const r of rows) {
        const d = (r.sellDate ?? "").slice(0, 10); const q = parseFloat(r.quantity) || 0;
        if (!d || q <= 0) continue;
        const m = d.slice(0, 7); if (byMonth.has(m)) byMonth.set(m, byMonth.get(m) + q);
        if (!last || d > last) last = d;
        if (d >= lim) last30 += q;
        if (d >= lim90) last90 += q;
        total += q; days[d] = (days[d] ?? 0) + q;
      }
      return { months: [...byMonth].map(([mes, qty]) => ({ mes, qty })), last, last30, last90, total, days, hasData: total > 0 };
    },
    enabled: open && !!codigo, staleTime: 10 * 60 * 1000, retry: false,
  });
  const sales = salesQ.data, vd = vdQ.data;

  // Los 4 precios del producto en cada almacén (vd-latest): costo, venta, directa y tienda
  const preciosQ = useQuery({
    queryKey: ["pds-precios-vd", idTienda, codigo],
    queryFn: () => fetchVdPricesByIdTienda(idTienda, codigo),
    enabled: open && !!idTienda, staleTime: 10 * 60 * 1000, retry: false,
  });

  const chartData = useMemo(() => {
    const m = new Map();
    (sales?.months ?? []).forEach(x => m.set(x.mes, { mes: x.mes, plataforma: x.qty, directa: 0 }));
    (vd?.months ?? []).forEach(x => { const e = m.get(x.mes) ?? { mes: x.mes, plataforma: 0, directa: 0 }; e.directa = x.qty; m.set(x.mes, e); });
    return [...m.values()].sort((a, b) => (a.mes < b.mes ? -1 : 1));
  }, [sales, vd]);

  // Proveedores que lo venden y a qué precio (asociaciones confirmadas de las ofertas de proveedor)
  const provQ = useQuery({
    queryKey: ["pds-proveedores", idTienda],
    queryFn: async () => {
      const matches = await base44.entities.OfferItemMatch.filter({ internal_offer_id: idTienda, status: "confirmed" }, "-created_date", 100);
      const itemIds = [...new Set(matches.map(m => m.offer_item_id).filter(Boolean))];
      if (!itemIds.length) return [];
      const items = await base44.entities.SupplierOfferItem.filter({ id: itemIds }, "-created_date", 200);
      const offerIds = [...new Set(items.map(i => i.offer_id).filter(Boolean))];
      const offers = offerIds.length ? await base44.entities.SupplierOffer.filter({ id: offerIds }, "-created_date", 200) : [];
      const offerById = new Map(offers.map(o => [o.id, o]));
      return items.map(i => {
        const o = offerById.get(i.offer_id);
        return { offerId: i.offer_id, supplier: o?.supplier_name ?? "—", offer: o?.offer_name ?? "—", cost: i.offered_cost, currency: i.currency || o?.default_currency || "USD",
                 min: i.min_qty, mult: i.pack_multiple, fecha: o?.valid_from ?? o?.created_at ?? o?.created_date ?? "", hasta: o?.valid_until ?? null };
      }).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    },
    enabled: open && !ventas && !!idTienda, staleTime: 5 * 60 * 1000, retry: false,
  });

  // Última vez que se reabasteció: el último pedido recibido que incluye el producto
  const reabQ = useQuery({
    queryKey: ["pds-reab", idTienda],
    queryFn: async () => {
      const lines = await base44.entities.PurchaseOrderItem.filter({ internal_offer_id: idTienda }, "-created_date", 100);
      const orderIds = [...new Set(lines.map(l => l.purchase_order_id).filter(Boolean))];
      if (!orderIds.length) return { last: null, open: null };
      const orders = await base44.entities.PurchaseOrder.filter({ id: orderIds }, "-created_date", 100);
      const done = orders.filter(o => ["recibido", "parcialmente_recibido"].includes(o.status))
        .sort((a, b) => String(b.updated_at ?? b.updated_date).localeCompare(String(a.updated_at ?? a.updated_date)))[0];
      const abierto = orders.find(o => !["recibido", "parcialmente_recibido", "cancelado", "borrador"].includes(o.status));
      return { last: done ? { fecha: done.updated_at ?? done.updated_date, id: done.id } : null, open: abierto ? abierto.status : null };
    },
    enabled: open && !ventas && !!idTienda, staleTime: 5 * 60 * 1000, retry: false,
  });

  // Día y mes con más ventas (plataforma + directa, últimos 12 meses)
  const bestDay = useMemo(() => {
    const all = {};
    for (const src of [sales?.days, vd?.days]) for (const [d, q] of Object.entries(src ?? {})) all[d] = (all[d] ?? 0) + q;
    const top = Object.entries(all).sort((a, b) => b[1] - a[1])[0];
    return top ? { fecha: top[0], qty: top[1] } : null;
  }, [sales, vd]);
  const bestMonth = useMemo(() => {
    const top = [...chartData].map(d => ({ mes: d.mes, qty: d.plataforma + d.directa })).sort((a, b) => b.qty - a.qty)[0];
    return top && top.qty > 0 ? top : null;
  }, [chartData]);

  const lastSaleAny = [sales?.lastSale, vd?.last].filter(Boolean).sort().pop() ?? null;
  const precioCosto = p?.precio ?? p?.precioCosto ?? null;   // «Precio Costo» en ap-latest / indg_ap_sub
  const mensual = (sales?.last30 ?? 0) + (vd?.last30 ?? 0);
  const [copiado, copiar] = useCopiado();

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
        {p && (
          <>
            <SheetHeader className="text-left">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${est.cls}`}>{est.label}</span>
                {p.estadoAnuncio && <span className="text-[11px] px-2 py-0.5 rounded-full border border-border text-muted-foreground">Anuncio: {p.estadoAnuncio}</span>}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <CopyChip label="Código" value={codigo} copiado={copiado === "codigo"} onCopy={() => copiar("codigo", codigo)} />
                <CopyChip label="ID Tienda" value={idTienda} copiado={copiado === "id"} onCopy={() => copiar("id", idTienda)} />
              </div>
              <SheetTitle className="text-base leading-snug">
                <button type="button" onClick={() => copiar("nombre", p.nombre)} title="Clic para copiar el nombre"
                  className="text-left hover:text-primary transition-colors inline">
                  {p.nombre}
                  {copiado === "nombre"
                    ? <span className="ml-2 inline-flex items-center gap-1 text-[11px] font-normal text-success align-middle"><Check size={12} /> Copiado</span>
                    : <Copy size={12} className="ml-2 inline text-muted-foreground align-middle" />}
                </button>
              </SheetTitle>
              <SheetDescription className="text-xs">
                {[p.almacenSel ?? p.proveedor, p.suministrador, p.categoria_online ?? p.categoriaOnline].filter(Boolean).join(" · ") || "—"}
              </SheetDescription>
            </SheetHeader>

            <div className="mt-4 space-y-5">
              <ImageGallery images={images} name={p.nombre} codigo={codigo} />

              {!ventas && (
                <Section icon={Activity} title="Estado actual">
                  <p className="text-sm">{est.txt}</p>
                </Section>
              )}

              <div className="grid grid-cols-2 gap-2">
                {!ventas && <Kpi label="Cuánto queda" value={num(cantidad)} cls={cantidad === 0 ? "text-destructive" : ""}
                  sub={p.reserved_qty ? `${num(p.cantidad ?? 0)} + ${num(p.reserved_qty)} en reserva` : "unidades"} />}
                {!ventas && <Kpi label="Cobertura" value={dias != null ? (dias < 0.5 ? "menos de 1 día" : `${Math.round(dias)} días`) : "—"} sub="a la venta diaria actual" />}
                <Kpi label="Vende por día de venta" value={prom > 0 ? `aprox. ${Math.ceil(prom)}` : "—"} sub="aprox. · promedio de los días que sí vende" />
                <Kpi label="Promedio diario real" value={promTodos != null && promTodos > 0 ? `aprox. ${Math.ceil(promTodos)}` : "—"} sub="aprox. · contando también los días sin ventas" />
                <Kpi label="Vendido en 30 días" value={salesQ.isLoading || vdQ.isLoading ? "…" : num(mensual)} sub="plataforma + venta directa" />
                <Kpi label="Mes que más vendió" value={bestMonth ? fmtMes(bestMonth.mes) : "—"} sub={bestMonth ? `${num(bestMonth.qty)} unidades` : "últimos 12 meses"} />
                <Kpi label="Día que más vendió" value={bestDay ? fmtFecha(bestDay.fecha) : "—"} sub={bestDay ? `${num(bestDay.qty)} unidades` : "últimos 12 meses"} />
                <Kpi label="Última venta" value={lastSaleAny ? fmtFecha(lastSaleAny) : "—"} sub={lastSaleAny ? hace(lastSaleAny) : "sin ventas en 12 meses"} />
                <Kpi label="Precio costo" value={precioCosto != null ? `${num(precioCosto, 2)}` : "—"} sub="lo que cuesta el producto" />
              </div>

              {vm && (() => {
                const dsv = diasSinVender(vm);
                const tend = tendencia(vm);
                const quiebre = quiebreMesAnterior(vm);
                const act = vm.actualizado ? new Date(vm.actualizado) : null;
                return (
                  <Section icon={BarChart3} title="Ventas por mes">
                    <div className="grid grid-cols-2 gap-2">
                      <Kpi label="Hace cuánto vendió" value={textoUltimaVenta(vm)} cls={dsv != null && dsv > 90 ? "text-warning" : ""}
                        sub={vm.ultimaVenta ? `última venta: ${vm.ultimaVenta.split("-").reverse().join("/")}${dsv != null && dsv > 90 ? " · lleva mucho sin venderse" : ""}` : "sin ventas en el reporte"} />
                      <Kpi label="Meses con venta" value={vm.mesesConVenta12m != null ? `${num(vm.mesesConVenta12m)} de 12` : "—"}
                        sub={esEsporadico(vm) ? "Venta esporádica: vende pocos meses al año" : "en los últimos 12 meses"} cls={esEsporadico(vm) ? "text-warning" : ""} />
                      <Kpi label="Vendido en 12 meses" value={num(vm.ventas12m)} sub="unidades · aprox." />
                      <Kpi label="Vendido en 3 meses" value={num(vm.ventas3m)} sub="unidades · aprox." />
                      <Kpi label="Este mes" value={num(vm.ventasMesActual)} sub="unidades hasta hoy" />
                      <Kpi label="Mes anterior" value={num(vm.ventasMesAnterior)} sub="unidades" />
                    </div>
                    {tend && (
                      <p className={`text-xs font-medium ${TENDENCIA_CLASE[tend.dir]}`}>
                        {TENDENCIA_ICONO[tend.dir]} {tend.dir === "sube" ? "Vende más que el mes pasado" : tend.dir === "baja" ? "Vende menos que el mes pasado" : "Vende parecido al mes pasado"}
                        {" "}({tend.pct > 0 ? "+" : ""}{tend.pct}% aprox., comparando el ritmo diario de este mes con el del anterior)
                      </p>
                    )}
                    {quiebre && (
                      <p className="text-xs rounded-lg border border-warning/40 bg-warning/10 text-warning px-3 py-2">
                        El mes pasado estuvo agotado ~{quiebre.diasAgotado} días{quiebre.promedioReal != null ? `: su promedio real vendiendo fue aprox. ${num(quiebre.promedioReal, 1)}/día` : ""} (el promedio normal sale más bajo por eso).
                      </p>
                    )}
                    {act && !isNaN(act) && <p className="text-[10px] text-muted-foreground">Datos al {String(act.getDate()).padStart(2, "0")}/{String(act.getMonth() + 1).padStart(2, "0")}</p>}
                  </Section>
                );
              })()}

              <Section icon={Warehouse} title="Existencia y ventas por almacén">
                <WarehouseBreakdownSection codigo={codigo} almacenKey={almacenKey} />
              </Section>

              <Section icon={Tag} title="Precios del producto">
                {preciosQ.isLoading ? <Skeleton className="h-16 w-full" /> : !preciosQ.data?.length ? (
                  <Empty>El reporte de precios (vd-latest) no tiene filas para este producto (ID tienda {idTienda || "—"}, código {codigo || "—"}).{preciosQ.isError && ` (${preciosQ.error?.message})`}</Empty>
                ) : (
                  <div className="rounded-lg border border-border overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead><tr className="bg-muted/50 text-muted-foreground">
                        <th className="px-2 py-1.5 text-left font-medium">Almacén</th>
                        <th className="px-2 py-1.5 text-right font-medium" title="Precio Costo">Costo</th>
                        <th className="px-2 py-1.5 text-right font-medium" title="Precio Venta">Venta</th>
                        <th className="px-2 py-1.5 text-right font-medium" title="Precio Directa">Directa</th>
                        <th className="px-2 py-1.5 text-right font-medium" title="Precio Tienda">Tienda</th>
                      </tr></thead>
                      <tbody>
                        {preciosQ.data.map(r => {
                          const mio = almacenKey && String(r.warehouseKey) === String(almacenKey);
                          const money = (v) => (v != null ? `$${num(v, 2)}` : "—");
                          return (
                            <tr key={r.warehouseKey ?? r.warehouseName} className={`border-t border-border/60 ${mio ? "bg-primary/5" : ""}`}>
                              <td className="px-2 py-1.5">{r.warehouseName ?? r.warehouseKey}{mio && <span className="ml-1 text-[9px] text-primary">(este almacén)</span>}</td>
                              <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">{money(r.costo)}</td>
                              <td className="px-2 py-1.5 text-right tabular-nums font-medium">{money(r.venta)}</td>
                              <td className="px-2 py-1.5 text-right tabular-nums font-medium">{money(r.directa)}</td>
                              <td className="px-2 py-1.5 text-right tabular-nums font-medium">{money(r.precioTienda)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>

              <Section icon={Scale} title="Precios de la competencia">
                <CompetitorPricesBody codigo={codigo} />
              </Section>

              {!ventas && (
                <Section icon={History} title="Último reabastecimiento">
                  {reabQ.isLoading ? <Skeleton className="h-10 w-full" /> : reabQ.data?.last ? (
                    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm">
                      <strong>{fmtFecha(reabQ.data.last.fecha)}</strong> <span className="text-muted-foreground">· {hace(reabQ.data.last.fecha)}</span>
                      {reabQ.data.open && <p className="text-[11px] text-primary mt-0.5">Hay un pedido en curso con este producto ({reabQ.data.open.replace(/_/g, " ")}).</p>}
                    </div>
                  ) : (
                    <Empty>
                      No hay pedidos recibidos en el sistema con este producto.
                      {reabQ.data?.open && <> Hay un pedido en curso ({reabQ.data.open.replace(/_/g, " ")}).</>}
                    </Empty>
                  )}
                </Section>
              )}

              <Section icon={BarChart3} title="Venta por plataforma y venta directa (12 meses)">
                {salesQ.isLoading || vdQ.isLoading ? <Skeleton className="h-44 w-full" /> : !chartData.some(d => d.plataforma || d.directa) ? (
                  <Empty>Sin ventas registradas en los últimos 12 meses.{salesQ.isError && ` (Plataforma: ${salesQ.error?.message})`}{vdQ.isError && ` (Directa: ${vdQ.error?.message})`}</Empty>
                ) : (
                  <>
                    <div className="h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                          <XAxis dataKey="mes" tick={{ fontSize: 10 }} tickFormatter={fmtMes} />
                          <YAxis tick={{ fontSize: 10 }} />
                          <Tooltip formatter={(v, n) => [Number(v).toLocaleString(), n]} labelFormatter={fmtMes} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="plataforma" name="Plataforma" stackId="v" fill="var(--primary)" />
                          <Bar dataKey="directa" name="Venta directa" stackId="v" fill="var(--warning)" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Kpi label="Plataforma · 30 días" value={num(sales?.last30 ?? 0)} sub={sales?.lastSale ? `última: ${fmtFecha(sales.lastSale)}` : undefined} />
                      <Kpi label="Venta directa · 30 días" value={num(vd?.last30 ?? 0)} sub={vd?.last ? `última: ${fmtFecha(vd.last)}` : undefined} />
                    </div>
                  </>
                )}
              </Section>

              {!ventas && (
                <Section icon={Truck} title="Proveedores que lo venden">
                  {provQ.isLoading ? <Skeleton className="h-16 w-full" /> : !provQ.data?.length ? (
                    <Empty>Ningún proveedor lo tiene asociado en los catálogos registrados.</Empty>
                  ) : (
                    <div className="rounded-lg border border-border overflow-hidden">
                      <table className="w-full text-xs">
                        <thead><tr className="bg-muted/50 text-muted-foreground"><th className="px-2 py-1.5 text-left font-medium">Proveedor</th><th className="px-2 py-1.5 text-left font-medium">Catálogo</th><th className="px-2 py-1.5 text-right font-medium">Precio</th></tr></thead>
                        <tbody>
                          {provQ.data.map((r, i) => (
                            <tr key={i} className="border-t border-border/60">
                              <td className="px-2 py-1.5 font-medium">{r.supplier}{i === 0 && <span className="ml-1.5 text-[9px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">más reciente</span>}</td>
                              <td className="px-2 py-1.5 text-muted-foreground">
                                {r.offerId
                                  ? <Link to={`/procurement/SupplierOfferDetail/${r.offerId}`} onClick={() => onClose?.()} className="text-primary hover:underline" title="Abrir el catálogo para armar el pedido">{r.offer}</Link>
                                  : r.offer}
                                {r.hasta ? ` · hasta ${fmtFecha(r.hasta)}` : ""}
                              </td>
                              <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{r.currency} {num(r.cost, 2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Section>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
