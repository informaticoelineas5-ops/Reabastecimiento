import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchIndgBreakdownByCodes, almacenKeysOf } from "@/api/indgApSubClient";
import { getUserPreferences, DEFAULT_SELECTED_INDICES } from "@/api/userPreferencesClient";

/** Almacenes del usuario (sus claves) e índices de venta que tiene elegidos. */
export function useMyWarehouseContext() {
  const { data: prefs } = useQuery({ queryKey: ["user-preferences"], queryFn: getUserPreferences, staleTime: 5 * 60 * 1000 });
  return useMemo(() => ({
    mineKeys: almacenKeysOf(prefs?.almacenes?.length ? prefs.almacenes : prefs?.almacen ? [prefs.almacen] : []),
    selectedKeys: prefs?.selected_indices?.length ? prefs.selected_indices : DEFAULT_SELECTED_INDICES,
  }), [prefs]);
}

/** Desglose por almacén de varios códigos: Map(código → filas[]). */
export function useWarehouseBreakdown(codigos, enabled = true) {
  const list = useMemo(() => [...new Set((codigos ?? []).map(c => String(c ?? "").trim()).filter(c => c && c !== "—"))].sort(), [codigos]);
  return useQuery({
    queryKey: ["wh-breakdown", list.join("|")], enabled: enabled && list.length > 0,
    queryFn: () => fetchIndgBreakdownByCodes(list), staleTime: 5 * 60 * 1000, retry: 1, meta: { silent: true },
  });
}
