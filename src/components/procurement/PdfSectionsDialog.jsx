import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FileDown } from "lucide-react";

const LS = "reab_pdf_prev_v1";
const read = () => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch { return {}; } };
export const previousKeysOf = (orderId) => new Set(read()[orderId] ?? []);
const save = (orderId, keys) => { try { const m = read(); if (keys.size) m[orderId] = [...keys]; else delete m[orderId]; localStorage.setItem(LS, JSON.stringify(m)); } catch { /* sin almacenamiento */ } };

/**
 * Antes de generar el PDF o el Excel del pedido: marcar qué productos vienen de catálogos anteriores. En el PDF salen en un bloque aparte
 * («Catálogos anteriores»), para que el proveedor los tenga en cuenta aunque hoy no los ofrezca. La marca se recuerda por pedido en este navegador.
 */
export default function PdfSectionsDialog({ open, onClose, orderId, groups, onGenerate, format = "pdf" }) {
  const fmt = format === "excel" ? "Excel" : "PDF";
  const [prev, setPrev] = useState(new Set());
  useEffect(() => { if (open) setPrev(previousKeysOf(orderId)); }, [open, orderId]);
  const toggle = (k) => setPrev(p => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const go = () => { save(orderId, prev); onGenerate(prev); onClose(); };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{fmt} para el proveedor</DialogTitle>
          <DialogDescription>Marca los productos que son de <strong>catálogos anteriores</strong>: saldrán en un bloque aparte, debajo de los del último catálogo.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{prev.size} de {groups.length} marcados como de catálogos anteriores</span>
          <button type="button" className="text-primary hover:underline" onClick={() => setPrev(new Set())}>Desmarcar todos</button>
        </div>
        <div className="max-h-[50vh] overflow-y-auto rounded-lg border divide-y">
          {groups.map(g => (
            <label key={g.key} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/40">
              <Checkbox checked={prev.has(g.key)} onCheckedChange={() => toggle(g.key)} />
              <span className="w-24 flex-shrink-0 truncate font-mono text-xs text-muted-foreground">{g.supplier_product_code || "—"}</span>
              <span className="flex-1 truncate">{g.supplier_product_name || "—"}</span>
              <span className="text-xs text-muted-foreground">× {g.qty}</span>
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancelar</Button>
          <Button size="sm" onClick={go}><FileDown size={13} className="mr-1.5" />Generar {fmt}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
