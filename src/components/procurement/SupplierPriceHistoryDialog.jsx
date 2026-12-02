import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Search, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { friendlyError } from "@/utils/apiErrors";
import { getSupplierPriceHistory } from "@/api/supplierCatalogClient";

const fmtDate = (d) => { try { return d ? format(parseISO(String(d)), "dd MMM yyyy", { locale: es }) : "—"; } catch { return "—"; } };
const money = (v, cur) => (v == null ? "—" : `${cur ? `${cur} ` : ""}${Number(v).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);

/** Variación de precio: sube = rojo (pagamos más), baja = verde. */
export function PriceChange({ pct }) {
  if (pct == null || isNaN(Number(pct))) return <span className="text-muted-foreground">—</span>;
  const n = Number(pct);
  const Icon = n > 0 ? TrendingUp : n < 0 ? TrendingDown : Minus;
  const cls = n > 0 ? "text-destructive" : n < 0 ? "text-success" : "text-muted-foreground";
  return <span className={`inline-flex items-center gap-1 tabular-nums ${cls}`}><Icon size={12} />{n > 0 ? "+" : ""}{n.toFixed(1)}%</span>;
}

/**
 * Historial de precios de un proveedor: lo que se le aprobó en sus Ofertas, por producto, con la variación
 * frente a la vez anterior. Sale de GET /suppliers/{id}/price-history (últimas 4 por producto).
 */
export default function SupplierPriceHistoryDialog({ supplier, open, onClose }) {
  const [q, setQ] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["supplier-price-history", supplier?.id],
    queryFn: () => getSupplierPriceHistory(supplier.id, { limit: 4 }),
    enabled: open && !!supplier?.id, staleTime: 5 * 60 * 1000, retry: false,
  });

  const groups = useMemo(() => {
    const out = [...(data?.byCode ?? new Map()).entries()].map(([code, lines]) => ({ code, name: lines[0]?.name ?? "", lines }));
    const t = q.trim().toLowerCase();
    return (t ? out.filter(g => g.code.toLowerCase().includes(t) || g.name.toLowerCase().includes(t)) : out)
      .sort((a, b) => String(b.lines[0]?.date ?? "").localeCompare(String(a.lines[0]?.date ?? "")));
  }, [data, q]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setQ(""); onClose(); } }}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Precios de {supplier?.name}</DialogTitle>
          <DialogDescription>Lo que se le aprobó en sus ofertas, por producto: el más reciente primero y la variación frente a la vez anterior.</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
        ) : error ? (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">No se pudo cargar: {friendlyError(error)}</p>
        ) : data?.unavailable ? (
          <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">El servidor todavía no ofrece el historial de precios.</p>
        ) : !data?.byCode?.size ? (
          <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
            Aún no hay ofertas aprobadas de este proveedor con productos asociados a un código interno.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Buscar producto" placeholder="Buscar por nombre o código…" value={q} onChange={e => setQ(e.target.value)} className="h-9 pl-8" />
            </div>
            {groups.length === 0 && <p className="text-sm text-muted-foreground">Ningún producto coincide con «{q}».</p>}
            {groups.map(g => (
              <div key={g.code} className="rounded-lg border">
                <div className="flex flex-wrap items-baseline gap-x-2 border-b bg-muted/40 px-3 py-1.5">
                  <span className="text-sm font-medium">{g.name || "Producto"}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{g.code}</span>
                </div>
                <table className="w-full text-xs">
                  <tbody>
                    {g.lines.map((l, i) => (
                      <tr key={i} className="border-t first:border-t-0">
                        <td className="px-3 py-1.5 text-muted-foreground">{fmtDate(l.date)}</td>
                        <td className="px-3 py-1.5">
                          {l.quoteId ? <Link to={`/procurement/QuoteDetail/${l.quoteId}`} className="font-mono text-primary hover:underline">{l.quoteCode ?? "Oferta"}</Link>
                            : <span className="font-mono">{l.quoteCode ?? ""}</span>}
                        </td>
                        <td className={`px-3 py-1.5 text-right tabular-nums ${i === 0 ? "font-semibold" : ""}`}>{money(l.price, l.currency)}</td>
                        <td className="w-24 px-3 py-1.5 text-right"><PriceChange pct={l.changePct} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
