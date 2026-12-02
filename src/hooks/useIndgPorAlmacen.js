import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchIndgForAlmacenes } from "@/api/indgApSubClient";
import { extractAlmacenKey } from "@/api/salesIndicesClient";

const vacio = () => ({ products: new Map(), salesMap: new Map(), apMap: new Map() });
const enCurso = new Map();   // almacenKey → Promise: si ya se está descargando, no se pide otra vez (p. ej. al cambiar de bodegón y volver)

/**
 * Productos, índices de ventas, existencia y estado de anuncio de CADA almacén por separado (reporte indg_ap_sub filtrado
 * por almacenKey), como Catálogo, Panel y Ranking pero sin mezclar almacenes: lo necesita Propuesta de Bodegones, donde el
 * mismo producto aparece en varios bodegones con su propia existencia.
 *   keys: claves de almacén ("1053", "1201"…).
 * Devuelve { byKey: Map(key → { products, salesMap, apMap, loading, finished, error }), loading, error, errorKeys }.
 * La tabla puede pintarse con datos parciales mientras llegan las páginas (`loading`). La carga reutiliza la caché por almacén
 * de indgApSubClient (10 min) y la de React Query (["indg-bodegon", key]).
 */
export function useIndgPorAlmacen(keys, enabled = true) {
  const queryClient = useQueryClient();
  const sig = [...(keys ?? [])].sort().join("|");
  const [byKey, setByKey] = useState(() => new Map());

  useEffect(() => {
    if (!enabled || !sig) return;
    let cancelled = false;
    const poner = (key, estado) => setByKey(prev => new Map(prev).set(key, estado));

    for (const key of sig.split("|")) {
      const cacheKey = ["indg-bodegon", key];
      const cached = queryClient.getQueryData(cacheKey);
      if (cached) { poner(key, { ...cached, loading: false, finished: true, error: null }); continue; }

      if (!extractAlmacenKey(key)) {
        console.warn(`[bodegones] no se pudo resolver el almacenKey de «${key}»: no se cargan sus productos`);
        poner(key, { ...vacio(), loading: false, finished: true, error: new Error(`No se pudo identificar el código del almacén «${key}»`) });
        continue;
      }

      poner(key, { ...vacio(), loading: true, finished: false, error: null });
      let promesa = enCurso.get(key);
      const propia = !promesa;
      if (propia) {
        promesa = fetchIndgForAlmacenes([key], (parcial) => { if (!cancelled) poner(key, { ...parcial, loading: true, finished: false, error: null }); })
          .then((final) => { queryClient.setQueryData(cacheKey, final); return final; })
          .finally(() => { enCurso.delete(key); });
        enCurso.set(key, promesa);
      }
      promesa
        .then((final) => { if (!cancelled) poner(key, { ...final, loading: false, finished: true, error: null }); })
        .catch((error) => {
          console.error(`[indg_ap_sub] bodegón ${key}:`, error);
          if (!cancelled) poner(key, { ...vacio(), loading: false, finished: true, error });
        });
    }
    return () => { cancelled = true; };
  }, [sig, enabled, queryClient]);

  const lista = sig ? sig.split("|") : [];
  const loading = enabled && lista.some(k => !byKey.has(k) || byKey.get(k).loading);
  const errorKeys = lista.filter(k => byKey.get(k)?.error);
  return { byKey, loading, error: errorKeys.length ? byKey.get(errorKeys[0]).error : null, errorKeys };
}
