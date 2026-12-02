import React, { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Plus, TrendingUp, CheckCircle2, AlertCircle, Tag, Link2 } from "lucide-react";

// Nombres en español de los campos que pueden cambiar en una importación
const FIELD_LABEL = {
  offered_cost: "Precio",
  supplier_product_name: "Nombre",
  format: "Formato",
  availability: "Disponibilidad",
  supplier_description: "Descripción",
  valid_until: "Vigencia",
  pack_multiple: "Unidades por caja",
};
const fieldLabels = (changes) => Object.keys(changes).map((k) => FIELD_LABEL[k] ?? k).join(", ");
const money = (v) => `$${Number(v ?? 0).toFixed(2)}`;

export default function OfferUpdateSummaryModal({ open, onClose, summary }) {
  if (!summary) return null;

  const { inserted, updated, unchanged, notInNew, totalExtracted, invalidRows, sections, noPrice } = summary;
  const priceUpdated = updated.filter((u) => "offered_cost" in u.changes);
  const nameUpdated  = updated.filter((u) => !("offered_cost" in u.changes) && "supplier_product_name" in u.changes);
  const otherUpdated = updated.filter((u) => !("offered_cost" in u.changes) && !("supplier_product_name" in u.changes));
  const subieron = priceUpdated.filter((u) => Number(u.changes.offered_cost) > Number(u.oldItem.offered_cost ?? 0)).length;
  const bajaron  = priceUpdated.length - subieron;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 size={18} className="text-success" />
            Importación completada
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-5 pr-1">
          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <SummaryCard icon={<Plus size={15} />}         label="Nuevos"       count={inserted.length} color="blue"  />
            <SummaryCard icon={<TrendingUp size={15} />}   label="Actualizados" count={updated.length}  color="amber" />
            <SummaryCard icon={<CheckCircle2 size={15} />} label="Sin cambios"  count={unchanged}       color="green" />
            <SummaryCard icon={<AlertCircle size={15} />}  label="No en nueva"  count={notInNew.length} color="muted" />
          </div>

          {/* File stats */}
          {totalExtracted != null && (
            <p className="text-xs text-muted-foreground text-center -mt-1">
              {totalExtracted} filas leídas del archivo
              {sections > 0 && <span className="ml-1">· {sections} título{sections !== 1 ? "s" : ""} de sección</span>}
              {noPrice > 0 && <span className="ml-1">· {noPrice} sin precio</span>}
              {invalidRows > 0 && (
                <span className="ml-1 font-semibold text-warning">
                  · {invalidRows} ignorada{invalidRows !== 1 ? "s" : ""} (sin nombre ni código)
                </span>
              )}
            </p>
          )}

          {inserted.length === 0 && updated.length === 0 && (
            <div className="rounded-lg border border-success/25 bg-success/10 px-3 py-2.5 text-sm text-success">
              La lista no trajo cambios: todos los productos y precios ya estaban en el catálogo.
            </div>
          )}

          {/* New items */}
          {inserted.length > 0 && (
            <>
              <div className="flex items-start gap-2.5 rounded-lg border border-info/25 bg-info/10 px-3 py-2.5 text-sm text-info">
                <Link2 size={14} className="mt-0.5 shrink-0" />
                <p>
                  <strong>Qué sigue:</strong> los {inserted.length} producto{inserted.length !== 1 ? "s" : ""} nuevo{inserted.length !== 1 ? "s" : ""} aún no tienen
                  su equivalente en el catálogo. Ve a la pestaña <strong>Asociación</strong>, filtra por «Solo pendientes» y asócialos
                  (o márcalos como «Producto nuevo» si la tienda todavía no los vende).
                </p>
              </div>
              <Section title="Productos nuevos agregados" accent="blue" total={inserted.length} limit={25}>
                {(visible) => inserted.slice(0, visible).map((item, i) => (
                  <ItemRow
                    key={i}
                    name={item.supplier_product_name}
                    code={item.supplier_product_code}
                    right={item.offered_cost != null ? money(item.offered_cost) : "—"}
                  />
                ))}
              </Section>
            </>
          )}

          {/* Price updates */}
          {priceUpdated.length > 0 && (
            <Section
              title={`Precio actualizado · ${subieron} subieron, ${bajaron} bajaron`}
              accent="amber" total={priceUpdated.length} limit={25}
            >
              {(visible) => priceUpdated.slice(0, visible).map((u, i) => {
                const antes = Number(u.oldItem.offered_cost ?? 0);
                const ahora = Number(u.changes.offered_cost);
                const pct = antes > 0 ? ((ahora - antes) / antes) * 100 : null;
                const sube = ahora > antes;
                return (
                  <ItemRow
                    key={i}
                    name={u.newItem.supplier_product_name}
                    code={u.newItem.supplier_product_code}
                    right={
                      <span className="tabular-nums">
                        <span className="line-through text-muted-foreground">{money(antes)}</span>
                        <span className="mx-1 text-muted-foreground">→</span>
                        <span className="font-semibold text-warning">{money(ahora)}</span>
                        {pct != null && (
                          <span className={`ml-1.5 text-[11px] font-semibold ${sube ? "text-destructive" : "text-success"}`}>
                            {sube ? "▲" : "▼"} {Math.abs(pct).toFixed(1)}%
                          </span>
                        )}
                      </span>
                    }
                  />
                );
              })}
            </Section>
          )}

          {/* Name updates */}
          {nameUpdated.length > 0 && (
            <Section title="Nombre actualizado" accent="purple" total={nameUpdated.length} limit={15}>
              {(visible) => nameUpdated.slice(0, visible).map((u, i) => (
                <ItemRow
                  key={i}
                  name={u.oldItem.supplier_product_name}
                  code={u.newItem.supplier_product_code}
                  right={
                    <span className="text-xs text-primary max-w-[200px] truncate block">
                      → {u.changes.supplier_product_name}
                    </span>
                  }
                />
              ))}
            </Section>
          )}

          {/* Other field updates */}
          {otherUpdated.length > 0 && (
            <Section title="Otros datos actualizados" accent="gray" total={otherUpdated.length} limit={10}>
              {(visible) => otherUpdated.slice(0, visible).map((u, i) => (
                <ItemRow
                  key={i}
                  name={u.newItem.supplier_product_name}
                  code={u.newItem.supplier_product_code}
                  right={<span className="text-xs text-muted-foreground">{fieldLabels(u.changes)}</span>}
                />
              ))}
            </Section>
          )}

          {/* Not in new — informative only */}
          {notInNew.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
              <Tag size={14} className="mt-0.5 shrink-0 text-muted-foreground" />
              <div>
                <p className="font-medium text-foreground">
                  {notInNew.length} producto{notInNew.length !== 1 ? "s" : ""} no aparece{notInNew.length === 1 ? "" : "n"} en esta importación
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Se conservan en el catálogo sin modificación (nunca se borran).
                </p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button onClick={onClose}>Entendido</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SummaryCard({ icon, label, count, color }) {
  const styles = {
    blue:  "bg-info/10 border-info/25 text-info",
    amber: "bg-warning/10 border-warning/25 text-warning",
    green: "bg-success/10 border-success/25 text-success",
    muted: "bg-muted border-border text-muted-foreground",
  };
  return (
    <div className={`border rounded-lg p-3 text-center ${styles[color]}`}>
      <div className="flex justify-center mb-1 opacity-70">{icon}</div>
      <p className="text-2xl font-bold leading-none">{count}</p>
      <p className="text-xs mt-1 opacity-80">{label}</p>
    </div>
  );
}

// Lista con tope inicial y botón para ver todas las filas
function Section({ title, children, accent, total, limit }) {
  const [visible, setVisible] = useState(limit);
  const bar = {
    blue:   "border-l-info/60",
    amber:  "border-l-warning/60",
    purple: "border-l-primary/60",
    gray:   "border-l-border",
  };
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">{title}</p>
      <div className={`border border-border rounded-lg overflow-hidden divide-y divide-border/50 border-l-2 ${bar[accent] ?? ""}`}>
        {children(visible)}
        {total > visible && (
          <button
            type="button"
            onClick={() => setVisible(total)}
            className="w-full px-3 py-2 text-xs text-primary hover:bg-primary/5 text-left font-medium"
          >
            …y {total - visible} más · Ver todos
          </button>
        )}
      </div>
    </div>
  );
}

function ItemRow({ name, code, right }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
      <div className="flex-1 min-w-0">
        <p className="truncate font-medium text-foreground">{name}</p>
        {code && <p className="text-xs text-muted-foreground">{code}</p>}
      </div>
      <div className="shrink-0 text-right">{right}</div>
    </div>
  );
}
