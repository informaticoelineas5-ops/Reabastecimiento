import React, { useState } from "react";
import { PackageSearch } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CatalogProductSearch from "@/components/procurement/CatalogProductSearch";

const ok = (v) => v != null && String(v).trim() !== "" && String(v).trim() !== "—";

/**
 * Botón pequeño «¿Quién más lo tiene?» para una línea de producto: busca en todos los catálogos y compara precios.
 * Busca primero por el nombre y, si no sale nada, por Cód. Prod. TKC, código del proveedor e ID Tienda, en ese orden.
 */
export default function WhoElseHasIt({ code, name, supplierCode, storeId, className = "" }) {
  const [open, setOpen] = useState(false);
  const cascade = [["nombre", name], ["Cód. Prod. TKC", code], ["código del proveedor", supplierCode], ["ID Tienda", storeId]]
    .filter(([, v]) => ok(v)).map(([label, value]) => ({ label, value: String(value).trim() }));
  const term = cascade[0]?.value ?? "";
  if (!term) return null;
  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        title="¿Quién más lo tiene? Ver este producto en los catálogos de todos los proveedores y comparar precios"
        aria-label={`¿Quién más tiene ${name || code}?`}
        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/10 ${className}`}>
        <PackageSearch size={11} /> ¿Quién más lo tiene?
      </button>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent className="max-w-5xl">
            <DialogHeader>
              <DialogTitle>¿Quién más lo tiene?</DialogTitle>
              <DialogDescription>
                {name || code}{code && name ? ` · ${code}` : ""}. Precios de este producto en los catálogos de todos los proveedores, del más barato al más caro.
              </DialogDescription>
            </DialogHeader>
            <CatalogProductSearch initialText={term} embedded cascade={cascade} />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
