import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info, Loader2, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fetchSalesIndicesByIds, computeIndiceAvg } from "@/api/salesIndicesClient";
import { fetchVmByIdTiendas, fetchIndgProductsByIdTiendas } from "@/api/indgApSubClient";
import { SELECTABLE_INDICES, DEFAULT_SELECTED_INDICES } from "@/api/userPreferencesClient";
import { diasSinVender, textoUltimaVenta, esEsporadico, detalleVm, tendencia, TENDENCIA_ICONO, TENDENCIA_CLASE } from "@/utils/ventasMes";
import { ceilToMultiple, calcEstadoStock, ESTADO_STYLES } from "@/components/procurement/ProposalTable";
import ProductDetailSheet from "@/components/product/ProductDetailSheet";
import { useWarehouseBreakdown, useMyWarehouseContext } from "@/hooks/useWarehouseBreakdown";
import { OtherStockCell } from "@/components/product/WarehouseBreakdown";
import { summarizeBreakdown, fmtN } from "@/utils/warehouseBreakdown";
import { splitNotes } from "@/lib/orderMeta";

const idxFmt = (v) => (v != null ? (v >= 1 ? Math.round(v) : v.toFixed(3)) : "—");

/**
 * Lo mismo que ve el comercial al armar el pedido (índices, cobertura, estado, propuesta), para que el analista sepa en qué
 * se basó. Usa la configuración con la que el comercial lo armó (índices elegidos y cobertura mín./máx.) si el pedido la trae;
 * si no, los valores por defecto, y lo avisa. La cantidad sugerida y el stock son los que quedaron guardados en cada línea.
 */
export default function OrderAnalysisPanel({ order, items }) {
  const meta = splitNotes(order?.notes).meta;
  const cfg = meta?.cfg ?? null;
  const keys = cfg?.indices?.length ? cfg.indices : DEFAULT_SELECTED_INDICES;
  const diasMin = cfg?.min ?? 30;
  const diasMax = cfg?.max ?? 90;
  const selected = useMemo(() => keys.map(k => SELECTABLE_INDICES.find(i => i.key === k)).filter(Boolean), [keys.join(",")]);

  const lines = useMemo(() => items.filter(i => i.status !== "excluded"), [items]);
  const withIdx = lines.filter(i => i.internal_offer_id && !i.is_new_product);
  const news = lines.filter(i => i.is_new_product || !i.internal_offer_id);
  const ids = useMemo(() => [...new Set(withIdx.map(i => String(i.internal_offer_id)))], [withIdx]);

  const { data: salesMap = new Map(), isFetching } = useQuery({
    queryKey: ["sales-indices-db", ids], queryFn: () => fetchSalesIndicesByIds(ids), staleTime: 30 * 60 * 1000, enabled: ids.length > 0,
  });
  const { data: vmMap = new Map() } = useQuery({
    queryKey: ["vm-by-ids", [...ids].sort()], queryFn: () => fetchVmByIdTiendas(ids), staleTime: 10 * 60 * 1000, enabled: ids.length > 0, meta: { silent: true },
  });

  const { data: prodMap = new Map() } = useQuery({
    queryKey: ["indg-products-by-ids", [...ids].sort()], queryFn: () => fetchIndgProductsByIdTiendas(ids), staleTime: 10 * 60 * 1000, enabled: ids.length > 0, meta: { silent: true },
  });

  // Existencia en el resto de almacenes y global, con los almacenes y los índices del analista
  const { mineKeys: myWarehouseKeys, selectedKeys: myIndexKeys } = useMyWarehouseContext();
  const { data: whData, isFetching: loadingWh } = useWarehouseBreakdown(withIdx.map(it => it.internal_product_code));

  const rows = useMemo(() => withIdx.map(it => {
    const sd = salesMap.get(String(it.internal_offer_id)) ?? null;
    const indice = computeIndiceAvg(sd, keys) ?? 0;
    const upc = it.pack_multiple > 1 ? it.pack_multiple : 1;
    const stockMin = indice > 0 ? ceilToMultiple(indice * diasMin, upc) : 0;
    const stockMax = indice > 0 ? ceilToMultiple(indice * diasMax, upc) : 0;
    const ef = it.current_stock ?? 0;
    const list = whData?.get(String(it.internal_product_code ?? "").trim());
    const wh = list?.length ? summarizeBreakdown(list, [...myWarehouseKeys, prodMap.get(String(it.internal_offer_id))?.almacenKey].filter(Boolean), myIndexKeys) : null;
    return { it, sd, indice, stockMin, stockMax, ef, wh, estado: calcEstadoStock(ef, stockMin, stockMax, indice), vm: vmMap.get(String(it.internal_offer_id)) ?? null };
  }).sort((a, b) => b.indice - a.indice), [withIdx, salesMap, vmMap, keys, diasMin, diasMax, whData, myWarehouseKeys, myIndexKeys, prodMap]);

  const [detail, setDetail] = useState(null);
  const open = (r) => {
    const base = prodMap.get(String(r.it.internal_offer_id)) ?? {};   // trae el almacén: sin él la ficha no consulta las ventas por plataforma
    setDetail({ ...base, nombre: r.it.product_name, codigo: r.it.internal_product_code || base.codigo, id_online: r.it.internal_offer_id, cantidad: r.ef,
      indices: r.sd ? { ...r.sd, vm: r.vm ?? r.sd.vm ?? null } : (r.vm ? { vm: r.vm } : undefined) });
  };

  const cur = order?.currency || "USD";
  const lineSub = (it) => (it.final_qty || 0) * (it.unit_cost || 0);
  const subRe = rows.reduce((s, r) => s + lineSub(r.it), 0);
  const subNew = news.reduce((s, it) => s + lineSub(it), 0);

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-muted/30 px-3 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="flex items-center gap-1.5 font-semibold"><SlidersHorizontal size={13} className="text-primary" />Criterio del comercial</span>
          <span><span className="text-muted-foreground">Cobertura mín.</span> <strong>{diasMin} días</strong></span>
          <span><span className="text-muted-foreground">Cobertura máx.</span> <strong>{diasMax} días</strong></span>
          <span className="flex flex-wrap items-center gap-1"><span className="text-muted-foreground">Índices de venta:</span>
            {selected.map(s => <Badge key={s.key} variant="outline" className="text-[10px] text-primary" title={s.label}>{s.short}</Badge>)}
          </span>
        </div>
        {!cfg && (
          <p className="mt-2 flex items-start gap-1.5 text-muted-foreground">
            <Info size={12} className="mt-0.5 flex-shrink-0" />
            Este pedido no guardó el criterio del comercial (es anterior a este cambio o el servidor no lo aceptó). Se muestran los valores por defecto: 30/90 días y los índices predeterminados; la cantidad sugerida sí es la que se guardó.
          </p>
        )}
      </div>

      {isFetching && <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={13} className="animate-spin text-primary" />Cargando índices de ventas…</p>}

      {rows.length > 0 && (
        <div className="overflow-auto rounded-lg border" style={{ maxHeight: "calc(100vh - 380px)", minHeight: "260px" }}>
          <table className="w-full text-xs" style={{ minWidth: "900px" }}>
            <thead className="sticky top-0 z-10 bg-muted">
              <tr className="border-b text-muted-foreground">
                <th className="px-2 py-2.5 text-left font-medium">Cód. TKC</th>
                <th className="px-2 py-2.5 text-left font-medium min-w-[200px]">Nombre</th>
                <th className="px-2 py-2.5 text-right font-medium" title="Existencia al armar el pedido">Stock</th>
                <th className="px-2 py-2.5 text-right font-medium" title="Existencia en los demás almacenes (clic: desglose)">Otros alm.</th>
                <th className="px-2 py-2.5 text-right font-medium" title="Suma de todos los almacenes">Global</th>
                <th className="px-2 py-2.5 text-center font-medium">Estado</th>
                <th className="px-2 py-2.5 text-right font-medium" title="Índice promedio de ventas diarias con los índices del comercial">I.AVG</th>
                <th className="px-2 py-2.5 text-right font-medium">Vende/día</th>
                <th className="px-2 py-2.5 text-right font-medium">Prom. real</th>
                <th className="px-2 py-2.5 text-right font-medium">Últ. venta</th>
                <th className="px-2 py-2.5 text-right font-medium">Tend.</th>
                {selected.map(s => <th key={s.key} className="px-2 py-2.5 text-right font-medium text-primary" title={s.label}>{s.short}</th>)}
                <th className="px-2 py-2.5 text-right font-medium">S.Mín</th>
                <th className="px-2 py-2.5 text-right font-medium">S.Máx</th>
                <th className="px-2 py-2.5 text-right font-medium text-info">Prop. Pedido</th>
                <th className="px-2 py-2.5 text-right font-medium text-primary">Cant. Final</th>
                <th className="px-2 py-2.5 text-right font-medium">P. Catálogo</th>
                <th className="px-2 py-2.5 text-right font-medium">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const t = tendencia(r.vm), dd = diasSinVender(r.vm);
                const changed = r.it.suggested_qty != null && r.it.suggested_qty !== r.it.final_qty;
                return (
                  <tr key={r.it.id} onClick={() => open(r)} className="cursor-pointer border-b border-border/50 last:border-0 hover:bg-muted/30" title="Clic para ver la ficha del producto">
                    <td className="px-2 py-2 font-mono font-semibold text-primary whitespace-nowrap">{r.it.internal_product_code || "—"}</td>
                    <td className="px-2 py-2 font-medium max-w-[280px] break-words">{r.it.product_name}</td>
                    <td className="px-2 py-2 text-right font-semibold">{r.ef}</td>
                    <td className="px-2 py-2 text-right"><OtherStockCell summary={r.wh} loading={loadingWh && !whData} qty={Math.max(0, r.it.suggested_qty ?? 0)} /></td>
                    <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">{r.wh ? fmtN(r.wh.global) : "—"}</td>
                    <td className="px-2 py-2 text-center"><Badge className={`text-[10px] px-1.5 py-0 border ${ESTADO_STYLES[r.estado] ?? ""}`}>{r.estado}</Badge></td>
                    <td className="px-2 py-2 text-right font-mono text-muted-foreground">{r.indice > 0 ? idxFmt(r.indice) : "—"}</td>
                    <td className="px-2 py-2 text-right font-mono text-muted-foreground">{r.sd?.prom_ventas_diario_mayor_0 > 0 ? Math.ceil(r.sd.prom_ventas_diario_mayor_0) : "—"}</td>
                    <td className="px-2 py-2 text-right font-mono text-muted-foreground">{r.sd?.prom_ventas_diario_todos > 0 ? Math.ceil(r.sd.prom_ventas_diario_todos) : "—"}</td>
                    <td className="px-2 py-2 text-right text-[11px] whitespace-nowrap" title={detalleVm(r.vm)}>
                      {r.vm ? <span className={dd != null && dd > 90 ? "text-warning" : "text-muted-foreground"}>{textoUltimaVenta(r.vm)}</span> : "—"}
                      {esEsporadico(r.vm) && <span className="ml-1 rounded bg-warning/15 px-1 text-[9px] text-warning">esporádico</span>}
                    </td>
                    <td className={`px-2 py-2 text-right text-[11px] whitespace-nowrap ${t ? TENDENCIA_CLASE[t.dir] : "text-muted-foreground"}`}>{t ? `${TENDENCIA_ICONO[t.dir]} ${t.pct > 0 ? "+" : ""}${t.pct}%` : "—"}</td>
                    {selected.map(s => <td key={s.key} className="px-2 py-2 text-right font-mono text-[11px] text-primary">{idxFmt(r.sd?.[s.key] ?? null)}</td>)}
                    <td className="px-2 py-2 text-right text-muted-foreground">{r.stockMin || "—"}</td>
                    <td className="px-2 py-2 text-right text-muted-foreground">{r.stockMax || "—"}</td>
                    <td className="px-2 py-2 text-right text-info">{r.it.suggested_qty ?? "—"}</td>
                    <td className={`px-2 py-2 text-right font-bold ${changed ? "text-primary" : ""}`} title={changed ? "El comercial cambió la cantidad sugerida" : undefined}>{r.it.final_qty}{changed ? " ✍" : ""}</td>
                    <td className="px-2 py-2 text-right text-muted-foreground whitespace-nowrap">{(r.it.unit_cost || 0).toFixed(2)}</td>
                    <td className="px-2 py-2 text-right font-semibold whitespace-nowrap">{lineSub(r.it).toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="sticky bottom-0 z-10 bg-muted">
              <tr className="border-t">
                <td colSpan={15 + selected.length} className="px-2 py-2 text-right text-xs font-semibold text-muted-foreground">Subtotal reabastecimiento ({rows.length}):</td>
                <td />
                <td className="px-2 py-2 text-right text-xs font-bold whitespace-nowrap">{cur} {subRe.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {news.length > 0 && (
        <p className="text-xs text-muted-foreground">{news.length} producto(s) nuevo(s) sin asociación interna: no tienen índices; la cantidad la decidió el comercial.</p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
        <span><strong>{rows.length}</strong> reabastecimiento · {cur} {subRe.toFixed(2)}</span>
        <span>+ <strong>{news.length}</strong> nuevos · {cur} {subNew.toFixed(2)}</span>
        <span className="text-sm font-bold">Total {cur} {(subRe + subNew).toFixed(2)}</span>
      </div>
      <ProductDetailSheet product={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
