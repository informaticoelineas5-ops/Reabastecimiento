import React, { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Loader2, PackageSearch, Search, X, TrendingDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { friendlyError } from "@/utils/apiErrors";
import { searchCatalogItems } from "@/api/supplierCatalogClient";

// Solo afecta a esta búsqueda de productos, no a la lista de catálogos de abajo
const VIGENCIAS = [["true", "En catálogos vigentes"], ["all", "En todos los catálogos"], ["false", "Solo en catálogos vencidos"]];
const ORDENES = [["precio", "Más barato primero"], ["servidor", "Por relevancia"]];
const PAGE = 100;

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
const costOf = (r) => { const c = pick(r, "offered_cost", "unit_price", "price"); const n = Number(c); return c == null || !Number.isFinite(n) || n <= 0 ? null : n; };
const curOf = (r) => String(pick(r, "currency") ?? "").toUpperCase() || "—";
const money = (n) => n.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Buscar un producto en TODOS los catálogos de proveedores a la vez (GET /supplier-offer-items/search): por nombre,
 * código del proveedor o código interno del producto asociado. Compara precios: marca el más barato y cuánto más
 * caro es cada uno. Los precios solo se comparan dentro de la misma moneda (sin tasa de cambio fiable por línea).
 *
 * `initialText`: búsqueda con la que arranca. `embedded`: sin tarjeta ni título, para usarlo dentro de un diálogo.
 * `cascade`: [{ label, value }] para «¿Quién más lo tiene?»: se busca por el primero (el nombre) y, si no aparece
 * nada, se pasa solo al siguiente (Cód. Prod. TKC, código del proveedor, ID Tienda) hasta encontrar algo.
 */
export default function CatalogProductSearch({ initialText = "", embedded = false, cascade = null }) {
  const navigate = useNavigate();
  const steps = (cascade ?? []).filter(c => String(c.value ?? "").trim().length >= 2);
  const first = steps[0]?.value ?? initialText;
  const [text, setText] = useState(String(first));
  const [term, setTerm] = useState(String(first).trim());
  const [step, setStep] = useState(0);   // en qué criterio de la cascada va
  const [valid, setValid] = useState("true");
  const [orden, setOrden] = useState("precio");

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
  const total = pages[0]?.total ?? 0;
  const unavailable = pages[0]?.unavailable;

  // Cascada: mientras se esté buscando lo que puso la cascada (no algo escrito a mano) y no salga nada, pasar al siguiente criterio
  const enCascada = steps.length > 0 && term === String(steps[step]?.value ?? "").trim();
  const vacio = qy.isSuccess && !unavailable && (pages[0]?.rows?.length ?? 0) === 0;
  useEffect(() => {
    if (!enCascada || !vacio || step >= steps.length - 1) return;
    const nx = String(steps[step + 1].value).trim();
    setStep(step + 1); setText(nx); setTerm(nx);
  }, [enCascada, vacio, step]); // eslint-disable-line react-hooks/exhaustive-deps
  // Al cambiar en qué catálogos se busca, la cascada vuelve a empezar por el nombre
  useEffect(() => {
    if (!steps.length || !enCascada || step === 0) return;
    const v0 = String(steps[0].value).trim(); setStep(0); setText(v0); setTerm(v0);
  }, [valid]); // eslint-disable-line react-hooks/exhaustive-deps
  const probados = enCascada ? steps.slice(0, step).map(s => s.label) : [];

  const { rows, minByCur, monedas } = useMemo(() => {
    // Red de seguridad: si el servidor no aplicara el filtro de vigencia, se aplica aquí con valid_until
    const hoy = format(new Date(), "yyyy-MM-dd");
    const base = (qy.data?.pages ?? []).flatMap(p => p.rows).filter(r => {
      if (valid === "all") return true;
      const until = pick(r, "valid_until"); const vencido = !!until && String(until).slice(0, 10) < hoy;
      return valid === "false" ? vencido : !vencido;
    });
    // Precio mínimo por moneda, sin contar los descontinuados
    const min = new Map(); const cuenta = new Map();
    base.forEach(r => {
      const c = costOf(r); if (c == null) return;
      const cur = curOf(r); cuenta.set(cur, (cuenta.get(cur) ?? 0) + 1);
      if (!r.discontinued && (!min.has(cur) || c < min.get(cur))) min.set(cur, c);
    });
    const monedasOrden = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    let out = base;
    if (orden === "precio") {
      const pos = (r) => { const i = monedasOrden.indexOf(curOf(r)); return i < 0 ? 999 : i; };
      out = [...base].sort((a, b) =>
        (a.discontinued ? 1 : 0) - (b.discontinued ? 1 : 0) || pos(a) - pos(b) || (costOf(a) ?? Infinity) - (costOf(b) ?? Infinity));
    }
    return { rows: out, minByCur: min, monedas: monedasOrden };
  }, [qy.data, valid, orden]);

  const proveedores = useMemo(() => new Set(rows.map(r => pick(r, "supplier_name")).filter(Boolean)).size, [rows]);
  const openCatalog = (offerId) => offerId && navigate(`/procurement/SupplierOfferDetail/${offerId}`);

  const body = (
    <>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Producto a buscar" placeholder="Nombre, código del proveedor o código interno…" value={text}
            onChange={e => setText(e.target.value)} className="h-9 pl-8 pr-8" autoFocus={embedded} />
          {text && (
            <button type="button" aria-label="Limpiar búsqueda" onClick={() => setText("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"><X size={14} /></button>
          )}
        </div>
        <select aria-label="Vigencia del catálogo" value={valid} onChange={e => setValid(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm">
          {VIGENCIAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select aria-label="Orden de los resultados" value={orden} onChange={e => setOrden(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm">
          {ORDENES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      {!enabled ? (
        <p className="text-xs text-muted-foreground">
          {text.trim().length === 1 ? "Escribe al menos 2 letras." : "Escribe un producto para ver qué proveedores lo tienen y quién lo da más barato. Los selectores de la derecha eligen en qué catálogos buscar y el orden."}
        </p>
      ) : qy.isLoading || (enCascada && vacio && step < steps.length - 1) ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" />Buscando…</p>
      ) : qy.error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">No se pudo buscar: {friendlyError(qy.error)}</p>
      ) : unavailable ? (
        <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">El servidor todavía no ofrece la búsqueda entre catálogos.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {enCascada && steps.length > 1
            ? <>Ningún catálogo {valid === "true" ? "vigente " : valid === "false" ? "vencido " : ""}tiene este producto: se buscó por {steps.map(s => s.label).join(", ")}. Prueba a escribir una o dos palabras (por ejemplo la marca){valid === "true" ? " o a buscar en todos los catálogos" : ""}.</>
            : <>Ningún catálogo {valid === "true" ? "vigente " : valid === "false" ? "vencido " : ""}tiene «{term}».</>}
        </p>
      ) : (
        <>
          <div className="space-y-0.5 text-xs text-muted-foreground">
            {enCascada && steps.length > 1 && (
              <p className="text-foreground">
                Encontrado por <strong>{steps[step].label}</strong>{probados.length ? <> (por {probados.join(" ni por ")} no salió nada)</> : null}.
                {step >= 2 && " Ojo: otro proveedor puede usar el mismo código para otro producto; revisa el nombre."}
              </p>
            )}
            <p>
              {rows.length.toLocaleString("es")} línea{rows.length === 1 ? "" : "s"} de {proveedores} proveedor{proveedores === 1 ? "" : "es"}
              {total > rows.length ? ` (de ${total.toLocaleString("es")} encontradas)` : ""}. Pulsa una para abrir su catálogo.
            </p>
            {monedas.length > 1 && <p className="text-warning">Hay precios en {monedas.join(", ")}: el más barato se marca dentro de cada moneda, no entre monedas.</p>}
            {qy.hasNextPage && <p>La comparación cuenta solo las líneas cargadas: pulsa «Ver más» abajo para incluir el resto.</p>}
          </div>
          <div className={`${embedded ? "max-h-[55vh]" : "max-h-[420px]"} overflow-auto rounded-lg border`}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                <tr className="text-left text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Producto</th>
                  <th className="px-3 py-2 font-medium">Proveedor · catálogo</th>
                  <th className="px-3 py-2 text-right font-medium">Precio</th>
                  <th className="px-3 py-2 text-right font-medium" title="Diferencia con el precio más barato en la misma moneda">Vs. más barato</th>
                  <th className="px-3 py-2 text-right font-medium">Mín · múlt.</th>
                  <th className="px-3 py-2 font-medium">Vigencia</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const offerId = pick(r, "offer_id", "supplier_offer_id");
                  const code = pick(r, "internal_product_code", "internal_product_codigo", "product_code");
                  const internalName = pick(r, "internal_product_name", "internal_product_nombre");
                  const cost = costOf(r); const cur = curOf(r); const min = minByCur.get(cur);
                  const best = cost != null && !r.discontinued && min != null && cost === min;
                  const pct = cost != null && min != null && min > 0 && !best ? ((cost - min) / min) * 100 : null;
                  return (
                    <tr key={r.id ?? i} tabIndex={offerId ? 0 : undefined}
                      onClick={() => openCatalog(offerId)}
                      onKeyDown={e => { if (offerId && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openCatalog(offerId); } }}
                      className={`border-t ${best ? "bg-success/5" : ""} ${offerId ? "cursor-pointer hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none" : ""} ${r.discontinued ? "opacity-60" : ""}`}>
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
                        {cost != null ? `${cur} ${money(cost)}` : "—"}
                        {best && <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-success/15 px-1.5 py-0.5 text-[10px] font-semibold text-success"><TrendingDown size={10} />Más barato</span>}
                      </td>
                      <td className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${pct == null ? "text-muted-foreground" : pct > 0 ? "text-destructive" : ""}`}>
                        {best ? "—" : pct == null ? "—" : pct < 0.05 ? "igual" : `+${pct.toLocaleString("es", { maximumFractionDigits: 1 })} %`}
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
    </>
  );

  if (embedded) return <div className="space-y-3">{body}</div>;
  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <PackageSearch size={16} className="text-primary" />
        <h2 className="text-sm font-semibold">Buscar un producto en todos los catálogos</h2>
        <span className="text-xs text-muted-foreground">Quién lo tiene y quién lo da más barato</span>
      </div>
      {body}
    </Card>
  );
}
