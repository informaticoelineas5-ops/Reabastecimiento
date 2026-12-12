import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, differenceInCalendarDays, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowLeft, FileText, History as HistoryIcon, Scale, Ship, Trash2, Plus, Upload, AlertTriangle, ExternalLink, Save, ClipboardList, FileUp, MessageSquareText, CheckCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import DemoBanner from "@/components/operations/DemoBanner";
import { QuoteStatusBadge, QuoteStepper } from "@/components/quotes/QuoteBits";
import QuoteLinesImporter from "@/components/quotes/QuoteLinesImporter";
import { getQuote, getQuoteHistory, updateQuote, deleteQuote, addQuoteItems, updateQuoteItem, deleteQuoteItem, transitionQuote, getOrderItems, createQuote } from "@/api/quotesClient";
import { subscribeReview, reviewDemoOn } from "@/lib/orderReviewStore";
import { getQuoteExt, setRequestedQty, setWaiting, linkVersions, quoteVersionSnapshot } from "@/lib/quoteVersionStore";
import { generateAmpliacionExcel } from "@/components/quotes/AmpliacionExcel";
import { availableTransitions, procurementRole, missingToApprove, QUOTE_EDITABLE, quoteStatusLabel } from "@/utils/quoteFlow";
import { TIPOS_FLUJO, PRIORIDADES_OFERTA, flujoLabel } from "@/data/catalogos";
import { useNomenclator } from "@/hooks/useNomenclator";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { getSupplierPriceHistory } from "@/api/supplierCatalogClient";
import { getPriceVarianceThreshold } from "@/api/systemVariablesClient";
import { PriceChange } from "@/components/procurement/SupplierPriceHistoryDialog";
import WhoElseHasIt from "@/components/procurement/WhoElseHasIt";

const fmtDate = (d) => { try { return d ? format(parseISO(String(d).slice(0, 10)), "d MMM yyyy", { locale: es }) : "—"; } catch { return d || "—"; } };
const fmtWhen = (d) => { try { return format(new Date(d), "d MMM yyyy HH:mm", { locale: es }); } catch { return d || ""; } };
const money = (n, c) => `${Number(n || 0).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c || ""}`.trim();
const sel = "mt-1 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm disabled:opacity-60";

function vigencia(validUntil) {
  if (!validUntil) return null;
  const d = differenceInCalendarDays(parseISO(String(validUntil).slice(0, 10)), new Date());
  if (d < 0) return { txt: `Vencida hace ${-d} día${d === -1 ? "" : "s"}`, cls: "border-destructive/40 bg-destructive/10 text-destructive" };
  if (d <= 3) return { txt: d === 0 ? "Vence hoy" : `Vence en ${d} día${d === 1 ? "" : "s"}`, cls: "border-warning/40 bg-warning/10 text-warning" };
  return { txt: `Oferta válida hasta ${fmtDate(validUntil)}`, cls: "border-border text-muted-foreground" };
}
const pctTxt = (v) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v}%`);
const diffCls = (v, invert = false) => (v == null || v === 0 ? "text-muted-foreground" : (v > 0) !== invert ? "text-destructive" : "text-success");

export default function QuoteDetail() {
  // Listas de «Validación de Datos»
  const EMPRESAS = useNomenclator("empresa").options;
  const MONEDAS = useNomenclator("moneda").options;
  const CONDICIONES_PAGO = useNomenclator("condicion_pago").options;
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const flags = useProcurementUser();
  const { user, isAuditor, isAdmin, isComercial, isAnalista } = flags;
  const role = procurementRole(flags);
  // Reunión 10-dic (Fase 3): productos nuevos, ampliación y versiones de la oferta; aprobación según el origen. De momento
  // solo con el modo de prueba encendido (lo enciende un admin desde el pedido), ver lib/quoteVersionStore.js
  useSyncExternalStore(subscribeReview, quoteVersionSnapshot, quoteVersionSnapshot);
  const flowV2 = reviewDemoOn();
  const ext = getQuoteExt(id);

  const { data, isLoading, error } = useQuery({ queryKey: ["supplier-quote", id], queryFn: () => getQuote(id) });
  const { data: hist } = useQuery({ queryKey: ["supplier-quote-history", id], queryFn: () => getQuoteHistory(id) });
  const q = data?.data;
  const { data: orderItems = [] } = useQuery({
    queryKey: ["purchase-order-items", q?.purchase_order_id], queryFn: () => getOrderItems(q.purchase_order_id), enabled: !!q?.purchase_order_id,
  });
  // Último precio aprobado de cada producto a este proveedor (otras Ofertas aprobadas), para comparar línea a línea
  const { data: priceHist } = useQuery({
    queryKey: ["supplier-price-history", q?.supplier_id],
    queryFn: () => getSupplierPriceHistory(q.supplier_id, { limit: 4 }),
    enabled: !!q?.supplier_id && !String(q?.supplier_id).startsWith("demo"), staleTime: 5 * 60 * 1000, retry: false,
  });
  const lastApproved = (it) => {
    const list = it.internal_product_code ? priceHist?.byCode?.get(String(it.internal_product_code)) : null;
    return list?.find(l => !l.quoteId || l.quoteId !== q?.id) ?? null;
  };
  const showLast = (priceHist?.byCode?.size ?? 0) > 0;

  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [reasonFor, setReasonFor] = useState(null);   // transición que pide motivo
  const [reason, setReason] = useState("");
  const [tab, setTab] = useState(null);               // pestaña activa (null = la de por defecto)
  const [lineMode, setLineMode] = useState(null);     // null | "archivo" | "manual": cómo se registra la respuesta del proveedor
  const [newLine, setNewLine] = useState({ product_name: "", supplier_product_code: "", offered_qty: "", unit_price: "" });
  const [cmpFilter, setCmpFilter] = useState("todas");
  const [selLines, setSelLines] = useState(() => new Set());   // líneas marcadas para quitarlas de una vez
  const [confirmDel, setConfirmDel] = useState(false);
  // Umbral de variación de precio pedido → oferta (Variables del sistema; 5 % si el servidor aún no lo tiene)
  const { data: thr } = useQuery({ queryKey: ["price-variance-threshold"], queryFn: getPriceVarianceThreshold, staleTime: 10 * 60 * 1000 });
  const thrPct = thr?.pct ?? 5;
  const overThr = (l) => l.price_diff_pct != null && Math.abs(Number(l.price_diff_pct)) > thrPct;

  useEffect(() => {
    if (!q) return;
    setForm({
      flow_type: q.flow_type ?? "importacion", company: q.company ?? "", merchandise: q.merchandise ?? "", currency: q.currency ?? "",
      valid_until: String(q.valid_until ?? "").slice(0, 10), payment_terms: q.payment_terms ?? "", priority: q.priority != null ? String(q.priority) : "",
      analysis_url: q.analysis_url ?? "", notes: q.notes ?? "",
    });
  }, [q]);

  // Si cambian las líneas (se quitaron o se reemplazó el archivo), la marca solo conserva las que siguen existiendo
  useEffect(() => {
    const ids = new Set((q?.items ?? []).map(it => it.id));
    setSelLines(p => { const n = new Set([...p].filter(x => ids.has(x))); return n.size === p.size ? p : n; });
  }, [q]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["supplier-quote", id] }),
      queryClient.invalidateQueries({ queryKey: ["supplier-quote-history", id] }),
      queryClient.invalidateQueries({ queryKey: ["supplier-quotes"] }),
      queryClient.invalidateQueries({ queryKey: ["purchase-orders"] }),
      queryClient.invalidateQueries({ queryKey: ["operations"] }),
    ]);
  };
  const run = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); await refresh(); if (ok) toast(typeof ok === "function" ? ok(r) : { title: ok }); return r; }
    catch (err) { toast({ title: "No se pudo completar", description: friendlyError(err), variant: "destructive" }); return null; }
    finally { setBusy(false); }
  };

  const transitions = useMemo(() => (q && !isAuditor ? availableTransitions(q.status, role) : []), [q, role, isAuditor]);
  const cmp = q?.comparison;
  const cmpLines = useMemo(() => {
    const ls = cmp?.lines ?? [];
    if (cmpFilter === "diferencias") return ls.filter(l => l.match !== "matched" || (l.qty_diff ?? 0) !== 0 || (l.price_diff_pct ?? 0) !== 0);
    if (cmpFilter === "faltan") return ls.filter(l => l.match === "missing");
    if (cmpFilter === "anadidas") return ls.filter(l => l.match === "added");
    if (cmpFilter === "precio") return ls.filter(overThr);
    return ls;
  }, [cmp, cmpFilter, thrPct]);

  if (isLoading) return <div className="space-y-3 p-6">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)}</div>;
  if (error || !q) return (
    <div className="space-y-3 p-6">
      <Link to="/procurement/Quotes" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft size={14} />Ofertas</Link>
      <p className="text-sm text-muted-foreground">{error ? friendlyError(error) : "No se encontró la oferta."}</p>
    </div>
  );

  const closed = ["aprobado", "desestimado"].includes(q.status);
  const canEditHead = !isAuditor && !closed && (isAdmin || isComercial);
  // Con la ampliación pedida (o ya sustituida por otra versión) lo que ofreció el proveedor queda bloqueado
  const canEditLines = !isAuditor && QUOTE_EDITABLE.includes(q.status) && (isAdmin || isComercial) && !(flowV2 && (ext.waiting || ext.next_id));
  const canEditAnalysis = !isAuditor && !closed && (isAdmin || isAnalista);
  const items = q.items ?? [];
  const vig = vigencia(q.valid_until);
  // ¿Las líneas siguen siendo la copia del pedido? (nadie las ajustó aún a lo que ofertó el proveedor)
  const linesAreOrderCopy = !!q.purchase_order_id && items.length > 0 && orderItems.length > 0 && items.every(it => {
    const o = orderItems.find(x => x.id === it.purchase_order_item_id);
    return o && Number(o.final_qty ?? 0) === Number(it.offered_qty ?? 0) && Number(o.unit_cost ?? 0) === Number(it.unit_price ?? 0);
  });
  // Mientras se prepara (antes de enviarla a IC), sin líneas o con la copia intacta del pedido, aún no hay nada «ofertado»:
  // se muestra «Esperando oferta» en vez de cantidades y precios que en realidad son los del pedido.
  // Una vez enviada a IC, lo que haya es lo ofertado (aunque coincida con el pedido: el proveedor lo aceptó tal cual).
  const esperandoOferta = ["en_proceso", "pendiente_propuesta_comercial"].includes(q.status) && (items.length === 0 || linesAreOrderCopy);
  const ESPERA = <span className="text-[11px] italic text-warning">Esperando oferta</span>;
  const falta = missingToApprove({ ...q, ...form });
  const faltaGuardado = missingToApprove(q);   // lo que falta en lo ya guardado (lo que verá IC y M/E)
  const dirty = Object.entries(form).some(([k, v]) => String(q[k] ?? "").slice(0, k === "valid_until" ? 10 : undefined) !== String(v ?? ""));
  const history = hist?.data ?? [];
  const lastNote = history.find(h => h.reason);

  // Productos que no estaban en el pedido («Nuevo (no pedido)») y cuáles se quieren comprar
  const isNew = (it) => !!q.purchase_order_id && orderItems.length > 0 && !orderItems.some(x => x.id === it.purchase_order_item_id);
  const newItems = items.filter(isNew);
  const wantedQty = (it) => Number(ext.requested?.[it.id]) || 0;
  const wanted = newItems.filter(it => wantedQty(it) > 0);
  const showWant = flowV2 && newItems.length > 0 && !ext.previous_id;
  // Oferta de un pedido sin productos nuevos: IC la aprueba directamente (M/E ya aprobó las cantidades en el pedido)
  const needsME = !q.purchase_order_id || newItems.length > 0;
  const shownTransitions = !flowV2 ? transitions : transitions
    .filter(t => !(ext.waiting && t.to === "pendiente_ic"))
    .map(t => (q.purchase_order_id && t.from.includes("pendiente_ic") && t.to === "pendiente_me"
      ? (needsME ? { ...t, label: "Aprobar precios y pasar a M/E (productos nuevos)" } : { ...t, to: "aprobado", label: "Aprobar oferta", bridge: true })
      : t));

  const pedirAmpliacion = () => {
    generateAmpliacionExcel(q, wanted.map(it => ({ ...it, qty: wantedQty(it) })));
    setWaiting(id, true, { user });
    toast({ title: "Ampliación pedida", description: "Se descargó el Excel para el proveedor. La oferta queda «Esperando respuesta del proveedor» hasta que registres su respuesta." });
  };
  // La respuesta del proveedor es la versión 2: una Oferta nueva con lo de la v1 + los productos nuevos pedidos.
  // La v1 se desestima («Sustituida por la versión 2») y queda tal cual para consulta.
  const registrarVersion2 = async () => {
    const nq = await run(async () => {
      const today = new Date().toISOString().slice(0, 10);
      const head = { supplier_id: q.supplier_id, purchase_order_id: q.purchase_order_id, flow_type: q.flow_type, company: q.company, comercial: q.comercial,
        merchandise: q.merchandise, received_date: today, valid_until: q.valid_until, currency: q.currency, payment_terms: q.payment_terms,
        priority: q.priority, origin_country: q.origin_country, notes: `Versión ${(Number(ext.version) || 1) + 1} de la oferta ${q.code}: el proveedor amplió la oferta con productos nuevos.` };
      const { data: created } = await createQuote(head, user);
      const lines = items.filter(it => !isNew(it) || wantedQty(it) > 0)
        .map(it => ({ ...it, offered_qty: isNew(it) ? wantedQty(it) : it.offered_qty, is_new_product: isNew(it) || !!it.is_new_product }));
      if (lines.length) await addQuoteItems(created.id, lines);
      await transitionQuote(id, "desestimado", { reason: `Sustituida por la versión ${(Number(ext.version) || 1) + 1} (${created.code ?? ""}): el proveedor amplió la oferta`, role, user });
      linkVersions(q, created);
      return created;
    }, (c) => ({ title: "Versión nueva registrada", description: `${c?.code ?? ""}: ajusta las líneas nuevas a lo que confirmó el proveedor y envíala a IC.` }));
    if (nq?.id) navigate(`/procurement/QuoteDetail/${nq.id}`);
  };

  const saveHead = () => run(() => updateQuote(id, {
    ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === "" ? null : v])),
    priority: form.priority ? Number(form.priority) : null,
  }), "Datos de la oferta guardados");

  const doTransition = async (t, why = null) => {
    if (t.to === "aprobado" && falta.length) {
      toast({ title: "Faltan datos para aprobar", description: falta.map(f => f.label).join(", "), variant: "destructive" });
      return;
    }
    const r = await run(() => transitionQuote(id, t.to, { reason: why, role, user, bridgeFromIC: !!t.bridge }), (res) => res?.operation
      ? { title: "Oferta aprobada", description: `Se creó la operación ${res.operation.code ?? ""}. Ábrela desde el aviso verde de arriba.` }
      : { title: `Oferta: ${quoteStatusLabel(t.to)}` });
    if (r) { setReasonFor(null); setReason(""); }
  };
  const sendToIC = shownTransitions.find(t => t.to === "pendiente_ic");
  // «Aceptó el pedido tal cual»: se envía a IC la copia del pedido, que en ese caso sí es la oferta.
  const confirmSend = (accepted) => {
    if (!sendToIC) return;
    // Los datos que exige la aprobación se completan ANTES de IC: después solo el comercial puede tocarlos y M/E quedaría bloqueado.
    if (faltaGuardado.length || dirty) {
      toast({ title: dirty ? "Guarda los datos antes de enviarla a IC" : "Completa los datos antes de enviarla a IC",
        description: dirty ? "Tienes cambios sin guardar en la pestaña Datos." : `Falta: ${faltaGuardado.map(f => f.label).join(", ")}. Sin esto M/E no podrá aprobarla.`, variant: "destructive" });
      setTab("datos");
      return;
    }
    if (!accepted && linesAreOrderCopy && !window.confirm(
      "Las líneas siguen siendo la copia exacta de tu pedido: todavía no has registrado lo que ofertó el proveedor. " +
      "Envíala así solo si el proveedor aceptó el pedido tal cual (mismas cantidades y precios). ¿Enviar a IC?")) return;
    if (accepted && !window.confirm("¿El proveedor aceptó todo el pedido tal cual (mismos productos, cantidades y precios)? La oferta se enviará a IC así.")) return;
    // El servidor exige un motivo también para pasar a IC: se manda uno que le sirve a IC de contexto.
    // Con el flujo nuevo, el comercial puede cambiarlo por su nota para IC antes de enviar.
    const auto = accepted ? "El proveedor aceptó el pedido tal cual (mismas cantidades y precios)"
      : linesAreOrderCopy ? "Enviada con las mismas cantidades y precios del pedido" : "Oferta del proveedor registrada; se envía a revisión de IC";
    if (flowV2) { setReason(auto); setReasonFor(sendToIC); } else doTransition(sendToIC, auto);
  };
  const askTransition = (t) => {
    if (t.to === "pendiente_ic") return confirmSend(false);
    if (t.reason || role === "admin" || flowV2) { setReason(""); setReasonFor(t); } else doTransition(t);
  };
  const noteOptional = flowV2 && !!reasonFor && !reasonFor.reason;

  const addLine = async () => {
    const qty = Number(newLine.offered_qty), price = Number(newLine.unit_price);
    if (!newLine.product_name.trim() || !(qty > 0)) return;
    const r = await run(() => addQuoteItems(id, [{ product_name: newLine.product_name.trim(), supplier_product_code: newLine.supplier_product_code.trim() || null,
      offered_qty: qty, unit_price: isNaN(price) ? 0 : price, currency: q.currency, unit: "u" }]), "Línea añadida");
    if (r) setNewLine({ product_name: "", supplier_product_code: "", offered_qty: "", unit_price: "" });
  };
  // Quitar varias líneas de una vez (p. ej. el proveedor solo tiene 2 de los 40 productos pedidos)
  const toggleLine = (lid) => setSelLines(p => { const n = new Set(p); if (n.has(lid)) n.delete(lid); else n.add(lid); return n; });
  const deleteSelected = async () => {
    const ids = items.filter(it => selLines.has(it.id)).map(it => it.id);
    setConfirmDel(false);
    if (!ids.length) return;
    let fallos = 0;
    const r = await run(async () => {
      for (const lid of ids) { try { await deleteQuoteItem(id, lid); } catch { fallos += 1; } }
      if (fallos === ids.length) throw new Error("No se pudo quitar ninguna línea.");
    }, () => ({ title: fallos ? `Quitadas ${ids.length - fallos} de ${ids.length} líneas` : `${ids.length} línea${ids.length === 1 ? "" : "s"} quitada${ids.length === 1 ? "" : "s"}`,
               description: fallos ? "Algunas no se pudieron quitar: vuelve a intentarlo con esas." : undefined }));
    if (r !== null) setSelLines(new Set());
  };
  const editLine = (it, k, v) => {
    const n = Number(v);
    if (v === "" || isNaN(n) || n === Number(it[k])) return;
    run(() => updateQuoteItem(id, it.id, { [k]: n }));
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-4 p-4 md:p-6 2xl:max-w-[1600px]">
      <Link to="/procurement/Quotes" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft size={14} />Ofertas</Link>

      {/* Cabecera */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-xl font-bold">{q.code}</h1>
            <QuoteStatusBadge status={q.status} />
            {vig && !closed && <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${vig.cls}`}>{vig.txt}</span>}
          </div>
          <p className="text-sm text-muted-foreground">
            {q.supplier_name} · {flujoLabel(q.flow_type)} · {q.company || "—"} · presentada el {fmtDate(q.received_date)}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            {q.purchase_order_id
              ? <Link className="inline-flex items-center gap-1 text-primary hover:underline" to={`/procurement/PurchaseOrderDetail/${q.purchase_order_id}`}><ClipboardList size={12} />Responde al pedido #{String(q.purchase_order_id).slice(-6).toUpperCase()}</Link>
              : <span>Oferta directa (sin pedido)</span>}
            {q.comercial && <span>Comercial: {q.comercial}</span>}
            {q.document_url && <a href={q.document_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink size={11} />Documento original (de la hoja)</a>}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-muted-foreground">Importe ofertado</p>
          {esperandoOferta
            ? <p className="text-lg font-semibold italic text-warning">Esperando la oferta del proveedor</p>
            : <p className="text-2xl font-bold tabular-nums">{money(q.total_amount, q.currency)}</p>}
          <p className="text-xs text-muted-foreground">{items.length} línea{items.length === 1 ? "" : "s"}{esperandoOferta && items.length ? " (copia del pedido)" : ""}</p>
        </div>
      </div>

      {data?.demo && <DemoBanner what="El módulo de Ofertas" />}

      {/* Versiones y ampliación (Fase 3, modo de prueba) */}
      {flowV2 && ext.next_id && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-info/30 bg-info/10 px-4 py-2.5 text-xs">
          <HistoryIcon size={14} className="text-info" />
          <span>Esta es la <strong>versión {ext.version ?? 1}</strong> y se guarda tal cual. El proveedor amplió la oferta: la vigente es la</span>
          <Link className="font-semibold text-primary hover:underline" to={`/procurement/QuoteDetail/${ext.next_id}`}>versión {(Number(ext.version) || 1) + 1} ({ext.next_code}) →</Link>
        </div>
      )}
      {flowV2 && ext.previous_id && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-info/30 bg-info/10 px-4 py-2.5 text-xs">
          <HistoryIcon size={14} className="text-info" />
          <span><strong>Versión {ext.version}</strong>. Parte de la</span>
          <Link className="font-semibold text-primary hover:underline" to={`/procurement/QuoteDetail/${ext.previous_id}`}>versión anterior ({ext.previous_code})</Link>
          <span>, que se guarda tal cual. Las líneas «Nuevo» llevan la cantidad que pediste: ajústalas a lo que confirmó el proveedor antes de enviarla a IC.</span>
        </div>
      )}
      {flowV2 && ext.waiting && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-xs">
          <AlertTriangle size={15} className="text-warning" />
          <span className="flex-1 min-w-[220px]"><strong>Esperando respuesta del proveedor.</strong> Se le pidió ampliar la oferta con {wanted.length} producto(s) nuevo(s){ext.waitingSince ? ` el ${fmtWhen(ext.waitingSince)}` : ""}. Lo que ya ofertó queda bloqueado.</span>
          {(isAdmin || isComercial) && !isAuditor && (
            <>
              <Button size="sm" disabled={busy} onClick={registrarVersion2}>Registrar su respuesta (versión {(Number(ext.version) || 1) + 1})</Button>
              <Button size="sm" variant="outline" onClick={() => generateAmpliacionExcel(q, wanted.map(it => ({ ...it, qty: wantedQty(it) })))}>Descargar otra vez el Excel</Button>
              <Button size="sm" variant="ghost" onClick={() => setWaiting(id, false)}>Cancelar la ampliación</Button>
            </>
          )}
        </div>
      )}
      {showWant && !ext.waiting && !ext.next_id && canEditLines && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-info/30 bg-info/5 px-4 py-3 text-xs">
          <Plus size={14} className="text-info" />
          <span className="flex-1 min-w-[220px]">
            La oferta trae <strong>{newItems.length} producto(s) que no estaban en el pedido</strong>. Si quieres comprar alguno, escribe «Cantidad que quiero» en las líneas marcadas «Nuevo» y pide la ampliación al proveedor.
            Lo que ofreció no se cambia: su respuesta se registrará como una versión nueva de la oferta.
          </span>
          <Button size="sm" variant="outline" disabled={!wanted.length} onClick={pedirAmpliacion}>Pedir ampliación al proveedor{wanted.length ? ` (${wanted.length})` : ""}</Button>
        </div>
      )}

      {q.operation_id && (
        <button type="button" onClick={() => navigate(`/procurement/OperationDetail/${q.operation_id}`)}
          className="flex w-full items-center gap-3 rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-left text-sm transition-colors hover:bg-success/15">
          <Ship size={18} className="shrink-0 text-success" />
          <span className="flex-1"><strong>Oferta aprobada.</strong> Ya existe su operación: el comercial la sigue desde Operaciones.</span>
          <span className="font-medium text-success">Abrir operación →</span>
        </button>
      )}

      <Card className="space-y-3 p-4">
        <QuoteStepper status={q.status} reason={q.status_reason} />
        {lastNote && !closed && (
          <p className="flex items-start gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs">
            <MessageSquareText size={13} className="mt-0.5 shrink-0 text-muted-foreground" />
            <span><span className="text-muted-foreground">Última nota · {lastNote.who}{lastNote.when ? `, ${fmtWhen(lastNote.when)}` : ""}:</span> {lastNote.reason}</span>
          </p>
        )}
        {flowV2 && q.status === "pendiente_me" && q.purchase_order_id && newItems.length > 0 && (
          <p className="text-xs text-info">M/E: revisa las líneas marcadas «Nuevo (no pedido)». El resto ya lo aprobaste en el pedido.</p>
        )}
        {shownTransitions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            {shownTransitions.map(t => (
              <Button key={t.to} size="sm" disabled={busy || (t.to === "pendiente_ic" && !items.length)}
                title={t.to === "pendiente_ic" && !items.length ? "Primero carga las líneas que ofertó el proveedor" : t.to === "pendiente_ic" && linesAreOrderCopy ? "Las líneas aún son la copia del pedido" : undefined}
                variant={t.kind === "reject" ? "outline" : t.kind === "side" ? "ghost" : "default"}
                className={t.kind === "reject" ? "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" : t.kind === "approve" ? "bg-success text-white hover:bg-success/90" : undefined}
                onClick={() => askTransition(t)}>
                {t.label}
              </Button>
            ))}
            {sendToIC && faltaGuardado.length > 0 && (
              <button type="button" onClick={() => setTab("datos")} className="flex items-center gap-1 text-xs text-warning hover:underline">
                <AlertTriangle size={13} />Antes de enviarla a IC completa en «Datos»: {faltaGuardado.map(f => f.label).join(", ")}
              </button>
            )}
            {q.status === "pendiente_me" && falta.length > 0 && (
              <button type="button" onClick={() => setTab("datos")} className="flex items-center gap-1 text-left text-xs text-warning hover:underline">
                <AlertTriangle size={13} className="shrink-0" />Para aprobar falta: {falta.map(f => f.label).join(", ")}.
                {canEditHead ? " Complétalo en «Datos»." : ` Lo completa el comercial${q.comercial ? ` (${q.comercial})` : ""} en «Datos»; avísale o recházala con el motivo.`}
              </button>
            )}
            {["en_proceso", "pendiente_propuesta_comercial"].includes(q.status) && !items.length && (
              <span className="flex items-center gap-1 text-xs text-warning"><AlertTriangle size={13} />Carga las líneas antes de enviarla a IC.</span>
            )}
          </div>
        )}
      </Card>

      <Tabs value={tab ?? (canEditLines || !items.length || !cmp ? "lineas" : "comparacion")} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="lineas" className="text-xs"><FileText size={13} className="mr-1" />Líneas ({items.length})</TabsTrigger>
          {cmp && <TabsTrigger value="comparacion" className="text-xs"><Scale size={13} className="mr-1" />Pedido contra oferta</TabsTrigger>}
          <TabsTrigger value="datos" className="text-xs"><Save size={13} className="mr-1" />Datos</TabsTrigger>
          <TabsTrigger value="historial" className="text-xs"><HistoryIcon size={13} className="mr-1" />Historial</TabsTrigger>
        </TabsList>

        {/* Líneas */}
        <TabsContent value="lineas" className="space-y-3">
          {/* 1) Aún no se registró la respuesta del proveedor: primero se elige cómo respondió */}
          {canEditLines && esperandoOferta && !lineMode && (
            <Card className="space-y-3 p-4">
              <div>
                <h3 className="text-sm font-semibold">Registra la respuesta del proveedor</h3>
                <p className="text-xs text-muted-foreground">
                  Ya le enviaste el pedido{q.purchase_order_id ? ` #${String(q.purchase_order_id).slice(-6).toUpperCase()}` : ""}. Ahora anota aquí lo que te contestó.
                  El pedido no se modifica: esto es la oferta, y en «Pedido contra oferta» se comparan las dos.
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <button type="button" onClick={() => setLineMode("archivo")}
                  className="rounded-lg border-2 border-border p-4 text-left transition-colors hover:border-primary hover:bg-primary/5">
                  <FileUp size={20} className="mb-2 text-primary" />
                  <p className="text-sm font-semibold">Me envió un archivo</p>
                  <p className="mt-1 text-xs text-muted-foreground">Excel, CSV o PDF con lo que ofrece. Lo más rápido cuando son muchas líneas: el sistema lo empareja solo con el pedido.</p>
                </button>
                <button type="button" onClick={() => setLineMode("manual")}
                  className="rounded-lg border-2 border-border p-4 text-left transition-colors hover:border-primary hover:bg-primary/5">
                  <MessageSquareText size={20} className="mb-2 text-primary" />
                  <p className="text-sm font-semibold">Me respondió por mensaje o llamada</p>
                  <p className="mt-1 text-xs text-muted-foreground">WhatsApp, correo o teléfono. Partes de lo que pediste y cambias solo lo que te dijo: cantidades, precios, lo que no tiene o lo que ofrece de más.</p>
                </button>
                {sendToIC && items.length > 0 && (
                  <button type="button" disabled={busy} onClick={() => confirmSend(true)}
                    className="rounded-lg border-2 border-border p-4 text-left transition-colors hover:border-success hover:bg-success/5">
                    <CheckCheck size={20} className="mb-2 text-success" />
                    <p className="text-sm font-semibold">Aceptó el pedido tal cual</p>
                    <p className="mt-1 text-xs text-muted-foreground">Mismos productos, cantidades y precios. No hay nada que cargar: se envía directamente a IC.</p>
                  </button>
                )}
              </div>
            </Card>
          )}

          {/* 2) Importar el archivo: ocupa la pestaña sola, sin la tabla debajo */}
          {canEditLines && lineMode === "archivo" && (
            <Card className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">{esperandoOferta ? "Cargar el archivo del proveedor" : "Reemplazar con otro archivo del proveedor"}</h3>
                  <p className="text-xs text-muted-foreground">Sube el archivo, revisa qué columna es cada dato y comprueba las líneas antes de guardarlas.</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setLineMode(null)}><ArrowLeft size={13} className="mr-1" />{esperandoOferta ? "Elegir otra vía" : "Cancelar"}</Button>
              </div>
              <QuoteLinesImporter quote={q} orderItems={orderItems} hasLines={items.length > 0} linesAreOrderCopy={linesAreOrderCopy}
                onImported={async () => { await refresh(); setLineMode(null); }} />
            </Card>
          )}

          {/* 3) Escribir a mano lo que dijo el proveedor (todavía es la copia del pedido) */}
          {canEditLines && esperandoOferta && lineMode === "manual" && (
            <div className="flex items-start justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-xs">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">Escribe lo que te dijo el proveedor</p>
                <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                  <li>Empiezas con lo que pediste. <strong className="text-foreground">Cambia solo lo que el proveedor te cambió</strong>: cada casilla se guarda al salir de ella.</li>
                  <li>¿No tiene un producto? Quítalo con la papelera: quedará como «No ofertado».</li>
                  <li>¿Te ofrece algo que no pediste (un sustituto o un extra)? Añádelo en la última fila.</li>
                </ul>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setLineMode(null)}><ArrowLeft size={13} className="mr-1" />Elegir otra vía</Button>
            </div>
          )}

          {/* 4) Ya está registrada la oferta: qué se puede hacer todavía */}
          {canEditLines && !esperandoOferta && lineMode !== "archivo" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-3 text-xs">
              <div>
                <p className="text-sm font-semibold text-foreground">Lo que ofertó el proveedor</p>
                <p className="text-muted-foreground">
                  Tiene que quedar <strong className="text-foreground">igual que el documento del proveedor</strong>. ¿Te equivocaste al cargarla o te corrigió algo? Cambia la casilla y se guarda sola.
                  ¿Te mandó un archivo nuevo, o la importación salió mal? Reemplaza todas las líneas con él. Cuando esté bien, pulsa «Enviar a IC» arriba: desde ahí ya no se puede cambiar.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setLineMode("archivo")}><Upload size={13} className="mr-1.5" />Reemplazar con otro archivo</Button>
            </div>
          )}
          {!canEditLines && !closed && !isAuditor && (
            <p className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">Las líneas están bloqueadas mientras la oferta está en revisión: IC y M/E aprueban exactamente lo que ven. Si hay un error de carga, IC la rechaza con el motivo y vuelve al comercial para corregirla.</p>
          )}

          {/* Tabla: oculta mientras se elige la vía o se importa un archivo, para no tener dos listas a la vez */}
          {(!canEditLines || (lineMode !== "archivo" && (!esperandoOferta || lineMode === "manual"))) && (
          <Card className="overflow-hidden">
            {canEditLines && items.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-3 py-2 text-xs">
                <span className="text-muted-foreground">
                  {selLines.size ? <><strong className="text-foreground">{selLines.size}</strong> de {items.length} marcadas</> : "Marca las casillas para quitar varias líneas de una vez."}
                </span>
                <div className="flex gap-2">
                  {selLines.size > 0 && <Button size="sm" variant="ghost" className="h-7" onClick={() => setSelLines(new Set())}>Desmarcar</Button>}
                  <Button size="sm" variant="outline" className="h-7 border-destructive/40 text-destructive hover:bg-destructive/10" disabled={busy || !selLines.size} onClick={() => setConfirmDel(true)}>
                    <Trash2 size={13} className="mr-1" />Quitar marcadas{selLines.size ? ` (${selLines.size})` : ""}
                  </Button>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    {canEditLines && (
                      <th className="w-8 px-2 py-2">
                        <Checkbox aria-label="Marcar todas" disabled={!items.length}
                          checked={items.length > 0 && items.every(it => selLines.has(it.id)) ? true : selLines.size ? "indeterminate" : false}
                          onCheckedChange={(v) => setSelLines(v === true ? new Set(items.map(it => it.id)) : new Set())} />
                      </th>
                    )}
                    <th className="px-3 py-2 text-left font-medium">Producto</th>
                    <th className="px-3 py-2 text-left font-medium">Código prov.</th>
                    <th className="px-3 py-2 text-right font-medium">Cantidad que ofrece</th>
                    <th className="px-3 py-2 text-right font-medium">Precio que ofrece</th>
                    <th className="px-3 py-2 text-right font-medium">Subtotal</th>
                    {showLast && <th className="px-3 py-2 text-right font-medium" title="Último precio que se le aprobó a este proveedor por el mismo producto">Último aprobado</th>}
                    {showWant && <th className="px-3 py-2 text-right font-medium" title="Solo en los productos nuevos: cuánto quieres comprar (se pide al proveedor como ampliación)">Cantidad que quiero</th>}
                    {canEditLines && <th className="w-10 px-2 py-2" />}
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 && (
                    <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-muted-foreground">Esta oferta aún no tiene líneas. Añade abajo lo que te ofreció el proveedor.</td></tr>
                  )}
                  {items.map(it => {
                    const oi = orderItems.find(x => x.id === it.purchase_order_item_id);
                    const pedQty = oi ? Number(oi.final_qty ?? 0) : null, pedPrice = oi ? Number(oi.unit_cost ?? 0) : null;
                    const hint = (v, ped, isPrice) => ped == null ? null : (
                      <p className={`mt-0.5 text-[10px] ${Number(v) === ped ? "text-muted-foreground" : "font-semibold text-warning"}`}>
                        {Number(v) === ped ? "igual al pedido" : `pediste ${isPrice ? ped.toLocaleString("es", { minimumFractionDigits: 2 }) : ped.toLocaleString("es")}`}
                      </p>
                    );
                    return (
                    <tr key={it.id} className={`border-t align-top ${selLines.has(it.id) ? "bg-destructive/5" : flowV2 && q.status === "pendiente_me" && isNew(it) ? "bg-info/5" : ""}`}>
                      {canEditLines && (
                        <td className="w-8 px-2 py-2.5"><Checkbox aria-label={`Marcar ${it.product_name}`} checked={selLines.has(it.id)} onCheckedChange={() => toggleLine(it.id)} /></td>
                      )}
                      <td className="px-3 py-1.5">
                        <p className="max-w-[340px] truncate">{it.product_name}</p>
                        {it.internal_product_code && <p className="font-mono text-[10px] text-muted-foreground">{it.internal_product_code}</p>}
                        {q.purchase_order_id && !oi && orderItems.length > 0 && (flowV2
                          ? <span className="inline-block rounded bg-info/15 px-1.5 py-0.5 text-[10px] font-semibold text-info">Nuevo (no pedido)</span>
                          : <p className="text-[10px] font-semibold text-info">No estaba en el pedido</p>)}
                        <WhoElseHasIt code={it.internal_product_code} name={it.product_name} supplierCode={it.supplier_product_code} storeId={it.internal_offer_id} className="-ml-1" />
                      </td>
                      <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">{it.supplier_product_code || "—"}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {canEditLines
                          ? <Input type="number" min="0" defaultValue={it.offered_qty} aria-label={`Cantidad de ${it.product_name}`} className="ml-auto h-8 w-24 text-right" onBlur={e => editLine(it, "offered_qty", e.target.value)} />
                          : Number(it.offered_qty ?? 0).toLocaleString("es")}
                        {canEditLines && hint(it.offered_qty, pedQty, false)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {canEditLines
                          ? <Input type="number" min="0" step="0.01" defaultValue={it.unit_price} aria-label={`Precio de ${it.product_name}`} className="ml-auto h-8 w-24 text-right" onBlur={e => editLine(it, "unit_price", e.target.value)} />
                          : Number(it.unit_price ?? 0).toLocaleString("es", { minimumFractionDigits: 2 })}
                        {canEditLines && hint(it.unit_price, pedPrice, true)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money(Number(it.offered_qty || 0) * Number(it.unit_price || 0))}</td>
                      {showLast && (() => {
                        const l = lastApproved(it);
                        if (!l?.price) return <td className="px-3 py-1.5 text-right text-xs text-muted-foreground">—</td>;
                        const same = !l.currency || !q.currency || l.currency === q.currency;
                        const pct = same && l.price > 0 && it.unit_price != null ? ((Number(it.unit_price) - l.price) / l.price) * 100 : null;
                        return (
                          <td className="px-3 py-1.5 text-right text-xs tabular-nums" title={l.quoteCode ? `Oferta ${l.quoteCode}` : undefined}>
                            <span className="text-muted-foreground">{l.currency ? `${l.currency} ` : ""}{l.price.toLocaleString("es", { minimumFractionDigits: 2 })}</span>
                            <span className="ml-1.5"><PriceChange pct={pct} /></span>
                          </td>
                        );
                      })()}
                      {showWant && (
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {!isNew(it) ? <span className="text-xs text-muted-foreground">—</span>
                            : canEditLines
                              ? <Input key={`w-${wantedQty(it)}`} type="number" min="0" defaultValue={wantedQty(it) || ""} placeholder="0" aria-label={`Cantidad que quiero de ${it.product_name}`}
                                  className="ml-auto h-8 w-24 border-info/40 text-right" onBlur={e => setRequestedQty(id, it.id, e.target.value)} />
                              : <span className="font-semibold">{wantedQty(it) || "—"}</span>}
                        </td>
                      )}
                      {canEditLines && (
                        <td className="px-2 py-1.5 text-right">
                          <button type="button" aria-label={`Quitar ${it.product_name}`} title="El proveedor no lo ofrece" disabled={busy} onClick={() => run(() => deleteQuoteItem(id, it.id), "Línea quitada")}
                            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 size={14} /></button>
                        </td>
                      )}
                    </tr>
                    );
                  })}
                  {canEditLines && (
                    <tr className="border-t bg-muted/20">
                      <td />
                      <td className="px-3 py-2"><Input placeholder="Producto que ofrece y no pediste…" aria-label="Nombre del producto" value={newLine.product_name} onChange={e => setNewLine(p => ({ ...p, product_name: e.target.value }))} className="h-8" /></td>
                      <td className="px-3 py-2"><Input placeholder="Código" aria-label="Código del proveedor" value={newLine.supplier_product_code} onChange={e => setNewLine(p => ({ ...p, supplier_product_code: e.target.value }))} className="h-8 w-28" /></td>
                      <td className="px-3 py-2"><Input type="number" min="0" placeholder="Cant." aria-label="Cantidad" value={newLine.offered_qty} onChange={e => setNewLine(p => ({ ...p, offered_qty: e.target.value }))} className="ml-auto h-8 w-24 text-right" /></td>
                      <td className="px-3 py-2"><Input type="number" min="0" step="0.01" placeholder="Precio" aria-label="Precio" value={newLine.unit_price} onChange={e => setNewLine(p => ({ ...p, unit_price: e.target.value }))} className="ml-auto h-8 w-24 text-right" /></td>
                      <td className="px-3 py-2 text-right" colSpan={(showLast ? 3 : 2) + (showWant ? 1 : 0)}>
                        <Button size="sm" variant="outline" disabled={busy || !newLine.product_name.trim() || !(Number(newLine.offered_qty) > 0)} onClick={addLine}><Plus size={13} className="mr-1" />Añadir</Button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
          )}
        </TabsContent>

        {/* Comparación con el pedido (informativa) */}
        {cmp && (
          <TabsContent value="comparacion" className="space-y-3">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {[
                ["Cumplimiento en cantidad", cmp.summary.qty_fill_rate_pct != null ? `${cmp.summary.qty_fill_rate_pct}%` : "—"],
                ["Líneas pedidas / ofertadas", `${cmp.summary.lines_ordered} / ${esperandoOferta ? "—" : cmp.summary.lines_offered}`],
                ["No ofertadas", cmp.summary.lines_missing],
                ["Añadidas por el proveedor", cmp.summary.lines_added],
                ["Importe: pedido → oferta", `${pctTxt(cmp.summary.total_diff_pct)}`],
                [`Precio cambia más de ±${thrPct} %`, (cmp.lines ?? []).filter(overThr).length],
              ].map(([l, v], i) => (
                <div key={l} className="rounded-lg border bg-card px-3 py-2">
                  <p className="text-[11px] text-muted-foreground">{l}</p>
                  {esperandoOferta && i !== 1
                    ? <p className="pt-1 text-sm font-semibold italic text-warning">Esperando oferta</p>
                    : <p className="text-lg font-bold tabular-nums">{v}</p>}
                </div>
              ))}
            </div>
            {esperandoOferta && (
              <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>Todavía no se ha cargado lo que ofertó el proveedor: la comparación aparecerá al importar su archivo o ajustar las líneas. Si el proveedor aceptó el pedido tal cual, envíala a IC y quedará como ofertado.</span>
              </p>
            )}
            {!esperandoOferta && (cmp.lines ?? []).some(overThr) && (
              <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>
                  {(cmp.lines ?? []).filter(overThr).length} producto(s) cambian de precio más de un {thrPct} % respecto al pedido. IC decide si el cambio es lógico y se acepta, o si se desestima la oferta.
                  {thr && !thr.fromServer && " (Umbral por defecto: aún no está en Variables del sistema.)"}
                </span>
              </p>
            )}
            <p className="text-xs text-muted-foreground">Comparación solo informativa: los productos de la oferta no se aceptan ni se rechazan uno a uno.</p>
            <div className="flex flex-wrap gap-1.5">
              {[["todas", "Todas"], ["diferencias", "Con diferencias"], ["precio", `Precio > ±${thrPct} %`], ["faltan", "No ofertadas"], ["anadidas", "Añadidas"]].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setCmpFilter(k)}
                  className={`rounded-full border px-3 py-1 text-xs ${cmpFilter === k ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}>{l}</button>
              ))}
            </div>
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Producto</th>
                      <th className="px-3 py-2 text-right font-medium">Pedido</th>
                      <th className="px-3 py-2 text-right font-medium">Ofertado</th>
                      <th className="px-3 py-2 text-right font-medium">Dif.</th>
                      <th className="px-3 py-2 text-right font-medium">Precio pedido</th>
                      <th className="px-3 py-2 text-right font-medium">Precio oferta</th>
                      <th className="px-3 py-2 text-right font-medium">Var. precio</th>
                      <th className="px-3 py-2 text-right font-medium">Vs. último pagado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cmpLines.map((l, i) => (
                      <tr key={i} className="border-t">
                        <td className="px-3 py-1.5">
                          <p className="max-w-[300px] truncate">{l.product_name}</p>
                          {!esperandoOferta && l.match !== "matched" && <span className={`text-[10px] font-semibold ${l.match === "missing" ? "text-destructive" : "text-info"}`}>{l.match === "missing" ? "No ofertada" : "Añadida por el proveedor"}</span>}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{l.ordered_qty ?? "—"}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{esperandoOferta ? ESPERA : (l.offered_qty ?? "—")}</td>
                        <td className={`px-3 py-1.5 text-right tabular-nums ${esperandoOferta ? "text-muted-foreground" : diffCls(l.qty_diff, true)}`}>{esperandoOferta || l.qty_diff == null ? "—" : `${l.qty_diff > 0 ? "+" : ""}${l.qty_diff}`}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{l.ordered_price ?? "—"}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{esperandoOferta ? ESPERA : (l.offered_price ?? "—")}</td>
                        <td className={`px-3 py-1.5 text-right tabular-nums ${esperandoOferta ? "text-muted-foreground" : diffCls(l.price_diff_pct)}`}>
                          {esperandoOferta ? "—" : overThr(l)
                            ? <span className="rounded bg-warning/15 px-1.5 py-0.5 font-semibold" title={`Supera el umbral de ±${thrPct} %`}>{pctTxt(l.price_diff_pct)}</span>
                            : pctTxt(l.price_diff_pct)}
                        </td>
                        <td className={`px-3 py-1.5 text-right tabular-nums ${diffCls(l.last_paid_diff_pct)}`}>{l.last_paid_price != null ? `${l.last_paid_price} (${pctTxt(l.last_paid_diff_pct)})` : "—"}</td>
                      </tr>
                    ))}
                    {!cmpLines.length && <tr><td colSpan={8} className="px-3 py-6 text-center text-xs text-muted-foreground">Nada con este filtro.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Card>
          </TabsContent>
        )}

        {/* Datos de cabecera */}
        <TabsContent value="datos">
          <Card className="space-y-3 p-4">
            {!canEditHead && !closed && !isAuditor && (
              <p className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Estos datos los rellena el comercial{q.comercial ? ` (${q.comercial})` : ""}.{canEditAnalysis ? " Tú puedes añadir el enlace al análisis de IC y observaciones." : " Si falta o está mal algo, pídeselo o rechaza la oferta indicando el motivo."}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="qd-flow" className="text-xs font-medium text-muted-foreground">Tipo de operación *</label>
                <select id="qd-flow" className={sel} disabled={!canEditHead} value={form.flow_type ?? ""} onChange={e => setForm(p => ({ ...p, flow_type: e.target.value }))}>
                  {TIPOS_FLUJO.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="qd-company" className="text-xs font-medium text-muted-foreground">Empresa *</label>
                <select id="qd-company" className={sel} disabled={!canEditHead} value={form.company ?? ""} onChange={e => setForm(p => ({ ...p, company: e.target.value }))}>
                  <option value="">—</option>{[...new Set([form.company, ...EMPRESAS].filter(Boolean))].map(x => <option key={x} value={x}>{x}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="qd-cur" className="text-xs font-medium text-muted-foreground">Moneda *</label>
                <select id="qd-cur" className={sel} disabled={!canEditHead} value={form.currency ?? ""} onChange={e => setForm(p => ({ ...p, currency: e.target.value }))}>
                  {[...new Set([form.currency, ...MONEDAS].filter(Boolean))].map(x => <option key={x} value={x}>{x}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="qd-merch" className="text-xs font-medium text-muted-foreground">Mercancía *</label>
                <Input id="qd-merch" className="mt-1" disabled={!canEditHead} value={form.merchandise ?? ""} onChange={e => setForm(p => ({ ...p, merchandise: e.target.value }))} />
              </div>
              <div>
                <label htmlFor="qd-until" className="text-xs font-medium text-muted-foreground">Oferta válida hasta *</label>
                <Input id="qd-until" type="date" className="mt-1" disabled={!canEditHead} value={form.valid_until ?? ""} onChange={e => setForm(p => ({ ...p, valid_until: e.target.value }))} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="qd-terms" className="text-xs font-medium text-muted-foreground">Condiciones de pago</label>
                <select id="qd-terms" className={sel} disabled={!canEditHead} value={form.payment_terms ?? ""} onChange={e => setForm(p => ({ ...p, payment_terms: e.target.value }))}>
                  <option value="">—</option>{[...new Set([form.payment_terms, ...CONDICIONES_PAGO].filter(Boolean))].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="qd-prio" className="text-xs font-medium text-muted-foreground">Prioridad (1 = más urgente)</label>
                <select id="qd-prio" className={sel} disabled={!canEditHead} value={form.priority ?? ""} onChange={e => setForm(p => ({ ...p, priority: e.target.value }))}>
                  <option value="">—</option>{PRIORIDADES_OFERTA.map(n => <option key={n} value={String(n)}>{n}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor="qd-an" className="text-xs font-medium text-muted-foreground">Enlace al análisis de IC</label>
                <Input id="qd-an" className="mt-1" disabled={!canEditAnalysis} placeholder={canEditAnalysis ? "Lo añade IC" : ""} value={form.analysis_url ?? ""} onChange={e => setForm(p => ({ ...p, analysis_url: e.target.value }))} />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor="qd-notes" className="text-xs font-medium text-muted-foreground">Observaciones</label>
                <Textarea id="qd-notes" className="mt-1" rows={2} disabled={!canEditHead && !canEditAnalysis} value={form.notes ?? ""} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {(isAdmin || isComercial) && q.status === "en_proceso" && !isAuditor ? (
                <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={busy}
                  onClick={async () => { if (await run(() => deleteQuote(id), "Oferta borrada")) navigate("/procurement/Quotes"); }}>
                  <Trash2 size={13} className="mr-1.5" />Borrar oferta
                </Button>
              ) : <span />}
              {(canEditHead || canEditAnalysis) && <Button size="sm" disabled={busy || !dirty} onClick={saveHead}><Save size={13} className="mr-1.5" />Guardar datos</Button>}
            </div>
          </Card>
        </TabsContent>

        {/* Historial de estados */}
        <TabsContent value="historial">
          <Card className="p-4">
            {history.length === 0 ? <p className="text-xs text-muted-foreground">Sin cambios registrados.</p> : (
              <ol className="space-y-2">
                {history.map((h, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-xs">
                    <span className="text-muted-foreground">{fmtWhen(h.when)}</span>
                    <span className="font-medium">{h.who}</span>
                    <span>{h.from ? <>pasó de «{quoteStatusLabel(h.from)}» a </> : "la registró en "}<strong>«{quoteStatusLabel(h.to)}»</strong></span>
                    {h.reason && <span className="text-muted-foreground">· {h.reason}</span>}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Motivo (rechazar, desestimar, concurrencia, no prioridad, o cualquier cambio del admin) */}
      <Dialog open={!!reasonFor} onOpenChange={(o) => { if (!o && !busy) setReasonFor(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{reasonFor?.label}</DialogTitle>
            <DialogDescription>{noteOptional
              ? "Nota para quien siga (opcional): alguna particularidad de tu decisión. Queda en el historial y se ve arriba de la oferta."
              : "Escribe el motivo. Queda en el historial de la oferta y lo ve el comercial."}</DialogDescription>
          </DialogHeader>
          <Textarea autoFocus rows={3} value={reason} onChange={e => setReason(e.target.value)} aria-label={noteOptional ? "Nota" : "Motivo"} placeholder={noteOptional ? "Nota (opcional)…" : "Motivo…"} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setReasonFor(null)} disabled={busy}>Cancelar</Button>
            <Button size="sm" disabled={busy || (!noteOptional && reason.trim().length < 3)} onClick={() => doTransition(reasonFor, reason.trim() || null)}>Confirmar</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmar antes de quitar varias líneas */}
      <Dialog open={confirmDel} onOpenChange={(o) => { if (!o && !busy) setConfirmDel(false); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>¿Quitar {selLines.size} línea{selLines.size === 1 ? "" : "s"}?</DialogTitle>
            <DialogDescription>
              {q.purchase_order_id
                ? "Son productos que el proveedor no ofrece: en «Pedido contra oferta» quedarán como «No ofertado»."
                : "Se quitan de esta oferta."} Si te equivocas, tendrás que volver a añadirlas o reemplazar con el archivo.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-48 overflow-y-auto rounded-md border px-3 py-2 text-xs text-muted-foreground">
            {items.filter(it => selLines.has(it.id)).map(it => <li key={it.id} className="truncate">{it.product_name}</li>)}
          </ul>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmDel(false)} disabled={busy}>Cancelar</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={deleteSelected}><Trash2 size={13} className="mr-1" />Quitar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
