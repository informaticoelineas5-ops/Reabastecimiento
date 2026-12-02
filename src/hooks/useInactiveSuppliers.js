import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Proveedores DESACTIVADOS (is_active === false). Una oferta pertenece a un proveedor por supplier_id y por supplier_name,
 * así que se comprueban los dos. Un proveedor desactivado no aparece en: lista de Ofertas, avisos de ofertas con productos
 * urgentes, «Proveedores de lo que más se vende», Agenda (contactos) ni avisos de la campana. Sus datos NO se borran:
 * al reactivarlo todo vuelve. Los pedidos y pagos ya existentes siguen visibles (hay dinero y mercancía en camino).
 */
export function useInactiveSuppliers() {
  const { data: suppliers = [] } = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => base44.entities.Supplier.list("name", 500),
    staleTime: 2 * 60 * 1000,
    meta: { silent: true },
  });
  return useMemo(() => {
    const ids = new Set(), names = new Set();
    for (const s of suppliers) if (s.is_active === false) { if (s.id) ids.add(s.id); if (s.name) names.add(String(s.name).trim().toLowerCase()); }
    const isInactiveOffer = (o) => !!o && ((o.supplier_id && ids.has(o.supplier_id)) || names.has(String(o.supplier_name ?? "").trim().toLowerCase()));
    return { inactiveIds: ids, inactiveNames: names, hayInactivos: ids.size > 0, isInactiveOffer };
  }, [suppliers]);
}
