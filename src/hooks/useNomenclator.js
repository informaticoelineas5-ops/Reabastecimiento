// Listas de «Validación de Datos» para los formularios. Mientras cargan (o si fallan) se usan las del código.
import { useQuery } from "@tanstack/react-query";
import { listNomenclators } from "@/api/nomenclatorsClient";
import { defaultNomenclatorRows } from "@/data/nomenclators";

const FALLBACK = defaultNomenclatorRows();
const bySort = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.value.localeCompare(b.value, "es");

export function useNomenclators() {
  return useQuery({
    queryKey: ["nomenclators"],
    queryFn: listNomenclators,
    staleTime: 10 * 60_000,
    meta: { silent: true },
  });
}

/**
 * Valores de una lista para un desplegable.
 * `keep`: valor (o valores) que ya tiene el registro; si está desactivado o no está en la lista, se añade al final
 * para que el formulario no lo pierda.
 */
export function useNomenclator(key, { keep } = {}) {
  const { data } = useNomenclators();
  const all = (data?.rows?.length ? data.rows : FALLBACK).filter(r => r.list_key === key);
  const items = all.filter(r => r.is_active !== false).sort(bySort);
  const options = items.map(r => r.value);
  const extras = [keep].flat().filter(Boolean).map(String).filter(v => !options.includes(v));
  return { items, all, options: [...options, ...extras], itemOf: (v) => all.find(r => r.value === v) ?? null };
}
