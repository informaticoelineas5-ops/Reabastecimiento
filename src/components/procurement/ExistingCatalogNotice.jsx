import React from "react";
import { useNavigate } from "react-router-dom";
import { addDays, format, parseISO } from "date-fns";
import { Info } from "lucide-react";

/** Días que se proponen para «Precios válidos hasta» al registrar un catálogo. */
export const DEFAULT_VALID_DAYS = 30;
export const todayLocal = () => format(new Date(), "yyyy-MM-dd");
export const defaultValidUntil = () => format(addDays(new Date(), DEFAULT_VALID_DAYS), "yyyy-MM-dd");

const fmt = (d) => { try { return format(parseISO(String(d).slice(0, 10)), "dd/MM/yyyy"); } catch { return d; } };
const createdOf = (o) => o.created_at ?? o.created_date ?? o.valid_from ?? "";

/**
 * Aviso al registrar un catálogo cuando el proveedor ya tiene uno con precios válidos:
 * si solo cambian precios o cantidades, conviene importar el archivo en ese catálogo en vez de crear otro.
 * `catalogs`: catálogos de ese proveedor. `onOpen`: se llama antes de navegar (para cerrar el diálogo).
 */
export default function ExistingCatalogNotice({ catalogs = [], onOpen }) {
  const navigate = useNavigate();
  const hoy = todayLocal();
  const validos = catalogs
    .filter(o => o.valid_until && String(o.valid_until).slice(0, 10) >= hoy)
    .sort((a, b) => String(createdOf(b)).localeCompare(String(createdOf(a))));
  if (!validos.length) return null;
  const ultimo = validos[0];
  return (
    <div className="flex gap-2 rounded-lg border border-info/30 bg-info/10 px-3 py-2 text-xs">
      <Info size={14} className="mt-0.5 shrink-0 text-info" />
      <div className="space-y-1">
        <p>
          Este proveedor ya tiene {validos.length === 1 ? "un catálogo válido" : `${validos.length} catálogos válidos`}: <strong>{ultimo.offer_name}</strong>, hasta el {fmt(ultimo.valid_until)}.
        </p>
        <p className="text-muted-foreground">
          Si te mandó <strong>la misma lista con precios o cantidades nuevas</strong>, ábrelo y carga el archivo en su pestaña Importar: se actualiza y te enseña qué cambió.
          Registra uno nuevo solo si es <strong>otra lista</strong> (otra temporada u otros productos).
        </p>
        <button type="button" className="font-medium text-info hover:underline"
          onClick={() => { onOpen?.(); navigate(`/procurement/SupplierOfferDetail/${ultimo.id}`); }}>
          Abrir ese catálogo →
        </button>
      </div>
    </div>
  );
}
