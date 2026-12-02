import React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FilterField } from "@/components/common/FilterBar";
import { X, Boxes, Tag, CalendarClock } from "lucide-react";

// Solo los filtros (selectores): la tarjeta la pone ViewToolbar y el buscador va aparte, en la fila de herramientas.
// `leading`: filtros que pone la pantalla al inicio de la misma franja (almacén, suministrador)
export default function CatalogFilters({ filters, onFiltersChange, availableEstados = [], leading = null, extraActive = false, onClearExtra = null }) {
  const update = (key, value) => onFiltersChange({ ...filters, [key]: value });

  const clear = () => {
    onFiltersChange({ search: "", estado_anuncio: "all", stock_status: "all", ultima_venta: "all", esporadica: false });
    onClearExtra?.();
  };

  const hasActiveFilters = extraActive || Object.entries(filters).some(([, v]) => v && v !== "" && v !== "all");

  return (
    <>
      {leading}

      <FilterField icon={Boxes} label="Stock">
        <Select value={filters.stock_status || "all"} onValueChange={(v) => update("stock_status", v)}>
          <SelectTrigger className="w-[125px] h-8 text-xs"><SelectValue placeholder="Stock" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todo stock</SelectItem>
            <SelectItem value="in_stock">Con stock</SelectItem>
            <SelectItem value="no_stock">Sin stock</SelectItem>
            <SelectItem value="reserva_only">Solo reserva</SelectItem>
          </SelectContent>
        </Select>
      </FilterField>

      <FilterField icon={Tag} label="Estado de anuncio">
        <Select value={filters.estado_anuncio || "all"} onValueChange={(v) => update("estado_anuncio", v)}>
          <SelectTrigger className="w-[165px] h-8 text-xs"><SelectValue placeholder="Estado anuncio" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los estados</SelectItem>
            {availableEstados.map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}
          </SelectContent>
        </Select>
      </FilterField>

      <FilterField icon={CalendarClock} label="Última venta">
        <Select value={filters.ultima_venta || "all"} onValueChange={(v) => update("ultima_venta", v)}>
          <SelectTrigger className="w-[170px] h-8 text-xs"><SelectValue placeholder="Última venta" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Cualquier última venta</SelectItem>
            <SelectItem value="30">Sin ventas en 30+ días</SelectItem>
            <SelectItem value="60">Sin ventas en 60+ días</SelectItem>
            <SelectItem value="90">Sin ventas en 90+ días</SelectItem>
            <SelectItem value="180">Sin ventas en 180+ días</SelectItem>
            <SelectItem value="none">Sin ventas registradas</SelectItem>
          </SelectContent>
        </Select>
      </FilterField>

      <button type="button" onClick={() => update("esporadica", !filters.esporadica)}
        title="Productos que vendieron en 4 meses o menos de los últimos 12"
        className={`h-8 px-2.5 inline-flex items-center rounded-md border text-xs transition-colors ${filters.esporadica ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
        Venta esporádica
      </button>

      {hasActiveFilters && (
        <button type="button" onClick={clear} title="Quitar todos los filtros"
          className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md text-xs text-destructive hover:bg-destructive/10 transition-colors">
          <X size={13} /> Limpiar
        </button>
      )}

    </>
  );
}
