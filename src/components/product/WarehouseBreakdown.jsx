import React, { useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMyWarehouseContext, useWarehouseBreakdown } from "@/hooks/useWarehouseBreakdown";
import { summarizeBreakdown, fmtN } from "@/utils/warehouseBreakdown";

/** Resumen del desglose de UN código. Devuelve undefined mientras carga y null si no hay datos. */
export function useBreakdownSummary(codigo, extraMineKeys = []) {
  const { mineKeys, selectedKeys } = useMyWarehouseContext();
  const q = useWarehouseBreakdown(codigo ? [codigo] : []);
  const rows = q.data?.get(String(codigo ?? "").trim());
  const summary = useMemo(() => (rows?.length ? summarizeBreakdown(rows, [...mineKeys, ...extraMineKeys.filter(Boolean)], selectedKeys) : null),
    [rows, mineKeys, selectedKeys, extraMineKeys.join("|")]);
  return { ...q, summary };
}

function Fila({ r, strong }) {
  return (
    <tr className={`border-t border-border/60 ${r.mine ? "bg-primary/5" : ""}`}>
      <td className="px-2 py-1.5">{r.almacenNombre}{r.mine && <span className="ml-1 text-[9px] text-primary">(tuyo)</span>}</td>
      <td className={`px-2 py-1.5 text-right tabular-nums ${strong ? "font-bold" : "font-semibold"}`}>{fmtN(r.existencia)}</td>
      <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">{fmtN(r.reserva)}</td>
      <td className="px-2 py-1.5 text-right tabular-nums" title="Promedio diario de venta (con tus índices)">{r.iavg != null ? fmtN(r.iavg, 2) : "—"}</td>
      <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground" title="Días que dura la existencia con ese ritmo de venta">{r.cobertura != null ? `${fmtN(r.cobertura)} d` : "—"}</td>
      <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">{fmtN(r.vm?.ventas12m)}</td>
    </tr>
  );
}

function Grupo({ titulo, rows }) {
  if (!rows.length) return null;
  return (
    <>
      <tr className="bg-muted/40"><td colSpan={6} className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</td></tr>
      {rows.map(r => <Fila key={r.almacenKey} r={r} />)}
    </>
  );
}

/** Tabla: tus almacenes, el resto y el total global. */
export function BreakdownTable({ summary }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-xs">
        <thead><tr className="bg-muted/50 text-muted-foreground">
          <th className="px-2 py-1.5 text-left font-medium">Almacén</th>
          <th className="px-2 py-1.5 text-right font-medium" title="Existencia física">Exist.</th>
          <th className="px-2 py-1.5 text-right font-medium">Reserva</th>
          <th className="px-2 py-1.5 text-right font-medium" title="Promedio diario de venta">Prom./día</th>
          <th className="px-2 py-1.5 text-right font-medium" title="Días de cobertura">Cobert.</th>
          <th className="px-2 py-1.5 text-right font-medium" title="Vendido en 12 meses (aprox.)">12 m</th>
        </tr></thead>
        <tbody>
          <Grupo titulo="Tus almacenes" rows={summary.mineRows} />
          <Grupo titulo="Otros almacenes" rows={summary.others} />
          <tr className="border-t-2 border-border bg-muted/30 font-semibold">
            <td className="px-2 py-1.5">Global ({summary.all.length} almacén{summary.all.length === 1 ? "" : "es"})</td>
            <td className="px-2 py-1.5 text-right tabular-nums font-bold">{fmtN(summary.global)}</td>
            <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">{fmtN(summary.reservaGlobal)}</td>
            <td className="px-2 py-1.5 text-right tabular-nums">{summary.iavgGlobal > 0 ? fmtN(summary.iavgGlobal, 2) : "—"}</td>
            <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">{summary.iavgGlobal > 0 ? `${fmtN(summary.global / summary.iavgGlobal)} d` : "—"}</td>
            <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">{fmtN(summary.ventas12mGlobal)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Para la ficha del producto: carga el desglose del código y lo muestra. `almacenKey` es el almacén desde el que se abrió la ficha. */
export function WarehouseBreakdownSection({ codigo, almacenKey }) {
  const { summary, isLoading, isError, error } = useBreakdownSummary(codigo, [almacenKey]);
  if (!codigo) return <p className="text-xs text-muted-foreground">Este producto no tiene código.</p>;
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  if (isError) return <p className="text-xs text-muted-foreground">No se pudo leer la existencia por almacén ({error?.message}).</p>;
  if (!summary) return <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">El reporte no tiene filas para el código {codigo}.</p>;
  return (
    <div className="space-y-1.5">
      <BreakdownTable summary={summary} />
      <p className="text-[10px] text-muted-foreground">La existencia global suma todos los almacenes. Los datos se refrescan por ciclos del reporte, no al segundo.</p>
    </div>
  );
}

/** Celda de tabla «Otros almacenes»: total y, al hacer clic, el desglose. `qty` es lo que se quiere pedir (si lo de otros lo cubre, se avisa). */
export function OtherStockCell({ summary, loading, qty = 0 }) {
  if (loading) return <span className="text-muted-foreground">…</span>;
  if (!summary) return <span className="text-muted-foreground">—</span>;
  const cubre = summary.cubre(qty);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1 rounded px-1 font-semibold tabular-nums hover:bg-muted" title="Clic para ver el desglose por almacén">
          {fmtN(summary.totalOthers)}
          {cubre && <span className="rounded border border-success/25 bg-success/10 px-1 text-[9px] font-semibold text-success" title="Lo que hay en otros almacenes cubre lo propuesto: valora transferir en vez de comprar">cubre</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[460px] max-w-[92vw] p-2" align="end"><BreakdownTable summary={summary} /></PopoverContent>
    </Popover>
  );
}
