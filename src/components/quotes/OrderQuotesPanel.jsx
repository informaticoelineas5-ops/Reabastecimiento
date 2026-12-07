import React from "react";
import { useNavigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { FileSignature, Plus, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { QuoteStatusBadge } from "@/components/quotes/QuoteBits";

const fmt = (d) => { try { return d ? format(parseISO(String(d).slice(0, 10)), "d MMM yyyy", { locale: es }) : "—"; } catch { return d || "—"; } };
// Mientras la oferta está en preparación, sus líneas pueden ser aún la copia del pedido: el % de cumplimiento no dice nada
const EN_PREPARACION = ["en_proceso", "pendiente_propuesta_comercial"];
const lineCount = (q) => q.items_count ?? q.item_count ?? (Array.isArray(q.items) ? q.items.length : null);
const money = (n, c) => `${Number(n || 0).toLocaleString("es", { maximumFractionDigits: 2 })} ${c || ""}`.trim();

/** Ofertas que el proveedor ha mandado para este pedido, y el botón para registrar una nueva. */
export default function OrderQuotesPanel({ quotes = [], canRegister, onRegister, loading }) {
  const navigate = useNavigate();
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><FileSignature size={15} className="text-primary" />Ofertas del proveedor para este pedido</h3>
        {canRegister && <Button size="sm" onClick={onRegister}><Plus size={13} className="mr-1.5" />Registrar oferta del proveedor</Button>}
      </div>
      {loading ? <p className="text-xs text-muted-foreground">Cargando…</p>
        : quotes.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {canRegister ? "Cuando el proveedor responda, registra aquí su oferta: se compara con este pedido y pasa a revisión de IC y M/E." : "Aún no hay ofertas para este pedido."}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {quotes.map(q => (
              <li key={q.id}>
                <button type="button" onClick={() => navigate(`/procurement/QuoteDetail/${q.id}`)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-muted/40">
                  <span className="font-mono font-semibold">{q.code}</span>
                  <QuoteStatusBadge status={q.status} />
                  <span className="flex-1 text-xs text-muted-foreground">Presentada {fmt(q.received_date)}
                    {lineCount(q) != null && ` · ${lineCount(q)} línea${lineCount(q) === 1 ? "" : "s"}`}
                    {EN_PREPARACION.includes(q.status)
                      ? " · en preparación: carga o ajusta lo que ofertó el proveedor"
                      : q.comparison?.summary?.qty_fill_rate_pct != null && ` · cumple ${q.comparison.summary.qty_fill_rate_pct}% de lo pedido`}</span>
                  {EN_PREPARACION.includes(q.status)
                    ? <span className="text-xs italic text-warning">Esperando oferta</span>
                    : <span className="tabular-nums">{money(q.total_amount, q.currency)}</span>}
                  <ChevronRight size={15} className="text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
    </Card>
  );
}
