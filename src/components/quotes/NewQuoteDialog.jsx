import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import SearchSelect from "@/components/common/SearchSelect";
import { friendlyError } from "@/utils/apiErrors";
import { createQuote, addQuoteItems, getOrderItems } from "@/api/quotesClient";
import { defaultFlowType } from "@/utils/quoteFlow";
import { orderStatusKey } from "@/utils/orderFlow";
import { TIPOS_FLUJO } from "@/data/catalogos";
import { useNomenclator } from "@/hooks/useNomenclator";
import { useProcurementUser } from "@/hooks/useProcurementUser";

const sel = "mt-1 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm";
const today = () => new Date().toISOString().slice(0, 10);
const normName = (v) => String(v ?? "").trim().toLowerCase();
const plusDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const empty = { supplier_id: "", purchase_order_id: "", flow_type: "importacion", company: "ELINEAS", merchandise: "", currency: "USD",
  valid_until: "", received_date: today(), payment_terms: "", document_url: "", notes: "" };

/**
 * Registrar una OFERTA del proveedor: la respuesta a un pedido o una oferta directa (sin pedido).
 * `presetOrder`: si se abre desde un pedido, el proveedor y el pedido ya vienen fijados.
 * Con pedido se pueden copiar sus líneas como punto de partida (luego se ajustan cantidades y precios a lo que ofertó).
 */
export default function NewQuoteDialog({ open, onClose, presetOrder = null, onCreated }) {
  // Listas de «Validación de Datos»
  const EMPRESAS = useNomenclator("empresa").options;
  const MONEDAS = useNomenclator("moneda").options;
  const CONDICIONES_PAGO = useNomenclator("condicion_pago").options;
  // Tipo de operación por defecto: el que diga «Tipo de proveedor» en Validación de Datos; si no, la regla de siempre
  const nomTipo = useNomenclator("tipo_proveedor");
  const flowFor = (s) => nomTipo.itemOf(s?.supplier_type ?? s?.tipo_proveedor)?.extra?.flow_type || defaultFlowType(s);
  const { toast } = useToast();
  const { user } = useProcurementUser();
  const [form, setForm] = useState(empty);
  const [copyLines, setCopyLines] = useState(true);
  const [saving, setSaving] = useState(false);
  // true si el proveedor salió del propio pedido; si no, el campo sigue editable para poder corregir la elección
  const [orderMatched, setOrderMatched] = useState(false);

  const { data: suppliers = [] } = useQuery({ queryKey: ["suppliers"], queryFn: () => base44.entities.Supplier.list("name", 1000), enabled: open });
  const { data: orders = [] } = useQuery({ queryKey: ["purchase-orders", "for-quotes"], queryFn: () => base44.entities.PurchaseOrder.list("-created_date", 300), enabled: open && !presetOrder });

  const supplier = useMemo(() => suppliers.find(s => s.id === form.supplier_id) ?? null, [suppliers, form.supplier_id]);
  const supplierOrders = useMemo(() => {
    if (!supplier) return [];
    return orders.filter(o => (o.supplier_id ? o.supplier_id === supplier.id : o.supplier_name === supplier.name))
      .filter(o => ["enviado_proveedor", "ofertado"].includes(orderStatusKey(o)));
  }, [orders, supplier]);

  useEffect(() => {
    if (!open) return;
    if (presetOrder) {
      // Pedidos antiguos (armados desde un catálogo) pueden no traer supplier_id: se busca también por nombre
      const s = suppliers.find(x => presetOrder.supplier_id && x.id === presetOrder.supplier_id)
        ?? suppliers.find(x => normName(x.name) === normName(presetOrder.supplier_name));
      setForm({ ...empty, received_date: today(), supplier_id: s?.id ?? "", purchase_order_id: presetOrder.id,
        currency: presetOrder.currency || "USD", flow_type: flowFor(s), valid_until: plusDays(30) });
      setOrderMatched(!!s);
    } else setForm({ ...empty, received_date: today(), valid_until: plusDays(30) });
    setCopyLines(true);
  }, [open, presetOrder, suppliers]);

  const set = (k) => (e) => setForm(p => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const pickSupplier = (id) => {
    const s = suppliers.find(x => x.id === id);
    setForm(p => ({ ...p, supplier_id: id, purchase_order_id: presetOrder ? presetOrder.id : "", flow_type: flowFor(s) }));
  };

  const supplierName = supplier?.name ?? presetOrder?.supplier_name ?? "";
  const valid = form.supplier_id && form.valid_until && form.currency && form.flow_type;

  const create = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      const body = {
        supplier_id: supplier?.id ?? presetOrder?.supplier_id ?? null, supplier_name: supplierName, supplier_code: supplier?.code ?? null,
        purchase_order_id: form.purchase_order_id || null, flow_type: form.flow_type, company: form.company,
        merchandise: form.merchandise.trim() || null, currency: form.currency, valid_until: form.valid_until,
        received_date: form.received_date || today(), payment_terms: form.payment_terms || null,
        document_url: form.document_url.trim() || null, notes: form.notes.trim() || null,
        comercial: user?.full_name || user?.email || null,
      };
      const { data: quote, demo } = await createQuote(body, user);
      let linesError = null;
      if (form.purchase_order_id && copyLines) try {
        const items = (await getOrderItems(form.purchase_order_id)).filter(i => i.status !== "excluded");
        if (items.length) {
          await addQuoteItems(quote.id, items.map(i => ({
            purchase_order_item_id: i.id, internal_product_code: i.internal_product_code ?? null, supplier_product_code: i.supplier_product_code ?? null,
            product_name: i.supplier_product_name || i.product_name || "", unit: i.unit ?? "u",
            offered_qty: Number(i.final_qty ?? 0), unit_price: Number(i.unit_cost ?? 0), currency: form.currency, is_new_product: !!i.is_new_product,
          })));
        }
      } catch (err) { linesError = err; }
      if (linesError) toast({ title: "Oferta registrada sin líneas", description: `No se pudieron copiar las líneas del pedido (${friendlyError(linesError)}). Cárgalas desde la oferta.`, variant: "destructive" });
      else toast({ title: "Oferta registrada", description: demo ? "Se guardó en este navegador (servidor simulado)." : `Oferta ${quote.code ?? ""} creada.` });
      onCreated?.(quote);
      onClose?.();
    } catch (err) {
      toast({ title: "No se pudo registrar la oferta", description: friendlyError(err), variant: "destructive" });
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onClose?.(); }}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Registrar oferta del proveedor</DialogTitle>
          <DialogDescription>Lo que el proveedor ofrece vender ahora (cantidades, precios y condiciones): su respuesta a un pedido, o una oferta que mandó sin pedido. Una simple lista de precios va en Catálogos. Luego cargas sus líneas y la envías a revisión.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Proveedor *</label>
            {presetOrder && orderMatched
              ? <p className="mt-1 text-sm font-medium">{supplierName}</p>
              : <SearchSelect className="mt-1" size="md" value={form.supplier_id} onChange={pickSupplier}
                  options={suppliers.filter(s => s.is_active !== false).map(s => ({ value: s.id, label: s.code ? `${s.name} · ${s.code}` : s.name }))} placeholder="Buscar proveedor…" />}
            {presetOrder && !orderMatched && suppliers.length > 0 && (
              <p className="mt-1 text-[11px] text-warning">
                El pedido indica «{presetOrder.supplier_name || "sin proveedor"}», pero no está vinculado a ningún proveedor del sistema. Elige ese mismo proveedor: el servidor rechaza uno distinto al del pedido.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="nq-order" className="text-xs font-medium text-muted-foreground">Pedido al que responde</label>
            {presetOrder
              ? <p className="mt-1 text-sm">Pedido #{presetOrder.id.slice(-6).toUpperCase()}</p>
              : (
                <select id="nq-order" className={sel} value={form.purchase_order_id} onChange={set("purchase_order_id")} disabled={!supplier}>
                  <option value="">Sin pedido (oferta directa)</option>
                  {supplierOrders.map(o => <option key={o.id} value={o.id}>Pedido #{o.id.slice(-6).toUpperCase()} · {o.offer_name || o.currency || ""}</option>)}
                </select>
              )}
            {!presetOrder && supplier && !supplierOrders.length && <p className="mt-1 text-[11px] text-muted-foreground">Este proveedor no tiene pedidos enviados: será una oferta directa.</p>}
          </div>

          {form.purchase_order_id && (
            <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
              <input type="checkbox" className="rounded" checked={copyLines} onChange={e => setCopyLines(e.target.checked)} />
              Empezar con los productos del pedido como borrador (después cargas el archivo del proveedor o los ajustas a lo que ofertó)
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="nq-flow" className="text-xs font-medium text-muted-foreground">Tipo de operación *</label>
              <select id="nq-flow" className={sel} value={form.flow_type} onChange={set("flow_type")}>
                {TIPOS_FLUJO.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="nq-company" className="text-xs font-medium text-muted-foreground">Empresa</label>
              <select id="nq-company" className={sel} value={form.company} onChange={set("company")}>
                {EMPRESAS.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="nq-merch" className="text-xs font-medium text-muted-foreground">Mercancía</label>
            <Input id="nq-merch" className="mt-1" placeholder="Ej.: Aceite de cocina" value={form.merchandise} onChange={set("merchandise")} />
            <p className="mt-1 text-[11px] text-muted-foreground">Resumen de lo que trae. Es obligatoria para aprobar la oferta.</p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="nq-cur" className="text-xs font-medium text-muted-foreground">Moneda *</label>
              <select id="nq-cur" className={sel} value={form.currency} onChange={set("currency")}>
                {[...new Set([form.currency, ...MONEDAS].filter(Boolean))].map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="nq-rec" className="text-xs font-medium text-muted-foreground">Presentada el</label>
              <Input id="nq-rec" type="date" className="mt-1" value={form.received_date} onChange={set("received_date")} />
            </div>
            <div>
              <label htmlFor="nq-until" className="text-xs font-medium text-muted-foreground">Oferta válida hasta *</label>
              <Input id="nq-until" type="date" className="mt-1" min={form.received_date || undefined} value={form.valid_until} onChange={set("valid_until")} />
            </div>
          </div>

          <div>
            <label htmlFor="nq-terms" className="text-xs font-medium text-muted-foreground">Condiciones de pago</label>
            <select id="nq-terms" className={sel} value={form.payment_terms} onChange={set("payment_terms")}>
              <option value="">—</option>
              {CONDICIONES_PAGO.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="nq-doc" className="text-xs font-medium text-muted-foreground">Enlace al documento del proveedor</label>
            <Input id="nq-doc" className="mt-1" placeholder="Enlace a la carpeta «Ofertas» de Drive (opcional)" value={form.document_url} onChange={set("document_url")} />
          </div>
          <div>
            <label htmlFor="nq-notes" className="text-xs font-medium text-muted-foreground">Observaciones</label>
            <Input id="nq-notes" className="mt-1" placeholder="Notas opcionales…" value={form.notes} onChange={set("notes")} />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button size="sm" onClick={create} disabled={saving || !valid}>{saving ? "Guardando…" : "Registrar oferta"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
