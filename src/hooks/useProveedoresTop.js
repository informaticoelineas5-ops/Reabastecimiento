import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { getUserPreferences, DEFAULT_SELECTED_INDICES } from "@/api/userPreferencesClient";
import { computeIndiceAvg } from "@/api/salesIndicesClient";
import { useIndgAlmacenes } from "@/hooks/useIndgAlmacenes";
import { useInactiveSuppliers } from "@/hooks/useInactiveSuppliers";

const isInactivo = (estado) => /desactivado|muerto|dead/i.test(String(estado ?? ""));
const PAGINAS = [0, 200, 400, 600, 800, 1000, 1200, 1400];

/**
 * Proveedores que tienen en una oferta vigente (asociación confirmada) alguno de los N productos de mayor venta diaria
 * de los almacenes del usuario. Comparte la caché con el Panel de Control (misma carga de productos y ofertas).
 * Devuelve { ids, names, loading }: identifican al proveedor por id y por nombre, porque la oferta guarda los dos.
 */
export function useProveedoresTop(enabled = true, top = 30) {
  const { data: prefs } = useQuery({ queryKey: ["user-preferences"], queryFn: getUserPreferences, staleTime: 5 * 60 * 1000, enabled });
  const almacenes = prefs?.almacenes?.length ? prefs.almacenes : (prefs?.almacen ? [prefs.almacen] : []);
  const selectedIndices = prefs?.selected_indices?.length ? prefs.selected_indices : DEFAULT_SELECTED_INDICES;
  const indg = useIndgAlmacenes(almacenes, enabled && !!prefs);
  const { isInactiveOffer } = useInactiveSuppliers();

  const { data: matchesAll = [] } = useQuery({
    queryKey: ["dash-matches"], meta: { silent: true }, enabled,
    queryFn: async () => {
      const pages = await Promise.all(PAGINAS.map(off => base44.entities.OfferItemMatch.list("-created_date", 200, off).catch(() => [])));
      return pages.flat().filter(m => m.status === "confirmed");
    },
    staleTime: 5 * 60 * 1000,
  });
  const { data: offersAll = [] } = useQuery({
    queryKey: ["dash-offers"], meta: { silent: true }, enabled,
    queryFn: () => base44.entities.SupplierOffer.list("-created_date", 200),
    staleTime: 5 * 60 * 1000,
  });

  return useMemo(() => {
    const hoy = new Date().toISOString().slice(0, 10);
    const vigentes = new Map(offersAll
      .filter(o => o.status !== "archived" && o.status !== "expired" && (!o.valid_until || o.valid_until >= hoy) && !isInactiveOffer(o))
      .map(o => [o.id, o]));
    const ofertasPorProducto = new Map();
    for (const mt of matchesAll) {
      const o = vigentes.get(mt.offer_id);
      if (!o || mt.internal_offer_id == null) continue;
      const k = String(mt.internal_offer_id);
      if (!ofertasPorProducto.has(k)) ofertasPorProducto.set(k, new Map());
      ofertasPorProducto.get(k).set(o.id, o);
    }

    const masVendidos = [];
    indg.products.forEach((p, key) => {
      if (isInactivo(p.estadoAnuncio)) return;
      const idx = indg.salesMap.get(String(p.id_online ?? key)) ?? p.indices ?? null;
      const avg = computeIndiceAvg(idx, selectedIndices);
      if (avg > 0) masVendidos.push({ k: String(p.id_online ?? key), avg });
    });
    masVendidos.sort((a, b) => b.avg - a.avg);

    const ids = new Set();
    const names = new Set();
    for (const { k } of masVendidos.slice(0, top)) {
      for (const o of ofertasPorProducto.get(k)?.values() ?? []) {
        if (o.supplier_id) ids.add(o.supplier_id);
        if (o.supplier_name) names.add(o.supplier_name);
      }
    }
    return { ids, names, loading: indg.loading || !indg.finished };
  }, [indg.products, indg.salesMap, indg.loading, indg.finished, matchesAll, offersAll, selectedIndices, top, isInactiveOffer]);
}
