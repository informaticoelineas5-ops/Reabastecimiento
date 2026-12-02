import React, { useMemo, useState } from "react";
import { Search, ChevronDown, X } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const MAX_SHOWN = 200;

/**
 * Filtro compacto de selección múltiple para barras de herramientas: un botón («Almacenes · 2») que abre
 * una lista con buscador y casillas. `options` puede ser un arreglo de textos o de { value, label, count }.
 */
export default function MultiFilterPopover({ label, icon: Icon, options, value, onChange, placeholder = "Buscar…", emptyText = "Sin opciones", width = "w-72" }) {
  const [search, setSearch] = useState("");
  const items = useMemo(() => options.map(o => (typeof o === "string" ? { value: o, label: o } : o)), [options]);
  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => (q ? items.filter(o => o.label.toLowerCase().includes(q)) : items), [items, q]);
  const toggle = (v) => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
  const active = value.length > 0;

  return (
    <Popover onOpenChange={(o) => { if (!o) setSearch(""); }}>
      <PopoverTrigger asChild>
        <button type="button"
          className={cn("h-8 px-3 rounded-md border text-xs font-medium transition-all duration-200 flex items-center gap-1.5",
            active ? "bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/30" : "bg-background hover:border-primary/40 hover:bg-primary/5")}>
          {Icon && <Icon size={12} />}
          {label}{active && <span className="rounded-full bg-primary-foreground/20 px-1.5 text-[10px]">{value.length}</span>}
          <ChevronDown size={11} className="opacity-70" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className={cn("p-0", width)}>
        <div className="flex items-center gap-2 border-b border-border px-2.5 h-9">
          <Search size={13} className="text-muted-foreground shrink-0" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder={placeholder}
            className="flex-1 h-full bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
          {search && <button type="button" onClick={() => setSearch("")} className="text-muted-foreground hover:text-foreground"><X size={12} /></button>}
        </div>
        {active && (
          <button type="button" onClick={() => onChange([])} className="w-full text-left px-3 py-1.5 text-[11px] italic text-muted-foreground hover:bg-muted hover:text-foreground border-b border-border/50">
            Quitar el filtro ({value.length})
          </button>
        )}
        <div className="max-h-64 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">{items.length === 0 ? emptyText : "Sin coincidencias"}</p>
          ) : filtered.slice(0, MAX_SHOWN).map(o => (
            <label key={o.value} className="flex items-center gap-2.5 px-3 py-1.5 text-xs cursor-pointer hover:bg-muted hover:text-foreground select-none">
              <Checkbox checked={value.includes(o.value)} onCheckedChange={() => toggle(o.value)} />
              <span className="truncate flex-1">{o.label}</span>
              {o.count != null && <span className="text-[10px] text-muted-foreground tabular-nums">{o.count}</span>}
            </label>
          ))}
          {filtered.length > MAX_SHOWN && <p className="px-3 py-1.5 text-[10px] text-muted-foreground border-t border-border/50">Mostrando {MAX_SHOWN} de {filtered.length}: escribe para filtrar</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
