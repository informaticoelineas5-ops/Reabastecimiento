import React, { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Loader2, PackageSearch, Search, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { friendlyError } from "@/utils/apiErrors";
import { searchCatalogItems } from "@/api/supplierCatalogClient";

const VIGENCIAS = [["true", "Catálogos vigentes"], ["all", "Todos"], ["false", "Solo vencidos"]];
const PAGE = 50;

function Vigencia({ until }) {
  if (!until) return <span className="text-muted-foreground">Sin fecha</span>;
  let d;
  try { d = differenceInCalendarDays(parseISO(String(until)), new Date()); } catch { return <span>—</span>; }
  const txt = format(parseISO(String(until)), "dd MMM yyyy", { locale: es });
  if (d < 0) return <span className="text-destructive">Vencido · {txt}</span>;
  if (d <= 7) return <span className="text-warning">Vence {d === 0 ? "hoy" : `en ${d} d`}</span>;
  return <span className="text-muted-foreground">Hasta {txt}</span>;
}

const pick = (r, ...keys) => { for (const k of keys) if (r?.[k] != null && r[k] !== "") return r[k]; return null; };

/**
 * Buscar un producto en TODOS los catálogos de proveedores a la vez (GET /supplier-offer-items/search): por nombre,
 * código del proveedor o código interno del producto asociado. Sirve para ver quién lo tiene y a qué precio.
 */
export default function CatalogProductSearch() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [valid, setValid] = useState("true");

  useEffect(() => { const t = setTimeout(() => setTerm(text.trim()), 350); return () => clearTimeout(t); }, [text]);

  const enabled = term.length >= 2;
  const qy = useInfiniteQuery({
    queryKey: ["catalog-search", term, valid],
    queryFn: ({ pageParam }) => searchCatalogItems(term, { valid: valid === "all" ? undefined : valid === "true", page: pageParam, pageSize: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasNext ? pages.length + 1 : undefined),
    enabled, staleTime: 60 * 1000, retry: false,
  });
  const pages = qy.data?.pages ?? [];
  const rows = pages.flatMap(p => p.rows);
  const total = pages[0]?.total ?? 0;
  const unavailable = pages[0]?.unavailable;

  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <PackageSearch size={16} className="text-primary" />
        <h2 className="text-sm font-semibold">Buscar un producto en todos los catálogos</h2>
        <span className="text-xs text-muted-foreground">Quién lo tiene y a qué precio</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Producto a buscar" placeholder="Nombre, código del proveedor o código interno…" value={text}
            onChange={e => setText(e.target.value)} className="h-9 pl-8 pr-8" />
          {text && (
            <button type="button" aria-label="Limpiar búsqueda" onClick={() => setText("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"><X size={14} /></button>
          )}
        </div>
        <select aria-label="Vigencia del catálogo" value={valid} onChange={e => setValid(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm">
          {VIGENCIAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      {!enabled ? (
        text.trim().length === 1 && <p className="text-xs text-muted-foreground">Escribe al menos 2 letras.</p>
      ) : qy.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" />Buscando…</p>
      ) : qy.error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">No se pudo buscar: {friendlyError(qy.error)}</p>
      ) : unavailable ? (
        <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">El servidor todavía no ofrece la búsqueda entre catálogos.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ningún catálogo tiene «{term}».</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{total.toLocaleString("es")} línea{total === 1 ? "" : "s"} encontrada{total === 1 ? "" : "s"}. Pulsa una para abrir su catálogo.</p>
          <div className="max-h-[420px] overflow-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                <tr className="text-left text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Producto</th>
                  <th className="px-3 py-2 font-medium">Proveedor · catálogo</th>
                  <th className="px-3 py-2 text-right font-medium">Precio</th>
                  <th className="px-3 py-2 text-right font-medium">Mín · múlt.</th>
                  <th className="px-3 py-2 font-medium">Vigencia</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const offerId = pick(r, "offer_id", "supplier_offer_id");
                  const code = pick(r, "internal_product_code", "internal_product_codigo", "product_code");
                  const internalName = pick(r, "internal_product_name", "internal_product_nombre");
                  const cost = pick(r, "offered_cost", "unit_price", "price");
                  return (
                    <tr key={r.id ?? i} tabIndex={offerId ? 0 : undefined}
                      onClick={() => offerId && navigate(`/procurement/SupplierOfferDetail/${offerId}`)}
                      onKeyDown={e => { if (offerId && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); navigate(`/procurement/SupplierOfferDetail/${offerId}`); } }}
                      className={`border-t ${offerId ? "cursor-pointer hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none" : ""} ${r.discontinued ? "opacity-60" : ""}`}>
                      <td className="px-3 py-2 max-w-[320px]">
                        <p className={`break-words ${r.discontinued ? "line-through" : ""}`}>{pick(r, "supplier_product_name", "product_name") ?? "—"}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {pick(r, "supplier_product_code") ?? "s/c"}{code ? ` · interno ${code}` : ""}{internalName ? ` · ${internalName}` : ""}
                        </p>
                        {r.discontinued && <span className="text-[10px] font-semibold text-destructive">Descontinuado</span>}
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-medium">{pick(r, "supplier_name") ?? "—"}</p>
                        <p className="text-[11px] text-muted-foreground">{pick(r, "offer_name") ?? ""}</p>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold whitespace-nowrap">
                        {cost != null ? `${pick(r, "currency") ?? ""} ${Number(cost).toLocaleString("es", { minimumFractionDigits: 2 })}` : "—"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{r.min_qty ?? 1} · {r.pack_multiple ?? 1}</td>
                      <td className="px-3 py-2 whitespace-nowrap"><Vigencia until={pick(r, "valid_until")} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {qy.hasNextPage && (
            <Button variant="outline" size="sm" disabled={qy.isFetchingNextPage} onClick={() => qy.fetchNextPage()}>
              {qy.isFetchingNextPage ? <Loader2 size={13} className="mr-1.5 animate-spin" /> : null}Ver más
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
