import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export const AVISOS_OFERTAS_KEY = ["reab-avisos-ofertas"];
// Fecha LOCAL (yyyy-MM-dd). toISOString() daba la fecha UTC: de noche «hoy/mañana» se corría un día.
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Clave compartida con la Agenda. Empieza por ["suppliers"] para que editar un proveedor la invalide.
export const SUPPLIERS_AGENDA_KEY = ["suppliers", "agenda"];

/**
 * Avisos de contacto: proveedores activos con el próximo contacto para hoy, mañana o ya vencido.
 * Cada aviso: { id, kind: "contacto", title, text, link }.
 */
export function useContactAvisos(enabled = true) {
  const { data = [] } = useQuery({
    queryKey: SUPPLIERS_AGENDA_KEY,
    queryFn: () => base44.entities.Supplier.list("name", 1000),
    enabled, staleTime: 30 * 1000, refetchInterval: 10 * 60 * 1000, meta: { silent: true },   // un aviso de fondo no debe llenar la pantalla de errores
  });
  const hoy = ymd(new Date());
  const manana = ymd(new Date(Date.now() + 864e5));
  return data
    .filter(s => s.is_active !== false && s.next_contact_date && s.next_contact_date.slice(0, 10) <= manana)
    .map(s => {
      const d = s.next_contact_date.slice(0, 10);
      const atraso = Math.round((new Date(`${hoy}T00:00:00`) - new Date(`${d}T00:00:00`)) / 864e5);
      return {
        id: `contacto-${s.id}`, kind: "contacto", date: d,
        title: `Contactar a ${s.name}`,
        text: atraso > 0 ? `Venció hace ${atraso} ${atraso === 1 ? "día" : "días"}` : d === hoy ? "Toca contactarlo hoy" : "Toca contactarlo mañana",
        urgent: atraso > 0,
        link: "/procurement/Suppliers",
      };
    })
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Avisos de ofertas a reabastecer: los calcula el Panel de Control (necesita los productos) y los deja en la caché. */
export function useOfertaAvisos(enabled = true) {
  const { data } = useQuery({
    queryKey: AVISOS_OFERTAS_KEY, queryFn: () => [], enabled: false, staleTime: Infinity,
  });
  return enabled ? (data ?? []) : [];
}
