import React from "react";

/**
 * Estructura común de las vistas con listado de productos (Catálogo, Ranking, Alertas, Panel, Reab. Directo, Índices…):
 *
 *   ┌ filtros ─────────────────────────────────────────────────────────┐   ← SOLO filtros (selectores)
 *   └──────────────────────────────────────────────────────────────────┘
 *   [ 🔍 buscador ............... ]   resumen/contadores      [Exportar] [Columnas]   ← buscador a la izquierda,
 *                                                                                          acciones a la derecha
 *
 *   filters : nodo con los filtros (selectores, chips, «Limpiar»…). Sin buscador.
 *   search  : el <input> del buscador (con su icono).
 *   summary : texto o contadores opcionales (p. ej. «5712 productos»), entre el buscador y las acciones.
 *   actions : <ExportMenu/> y <ColumnChooser/> (en ese orden), y cualquier otro botón de la vista.
 */
export default function ViewToolbar({ filters, search, summary, actions, className = "" }) {
  return (
    <div className={`space-y-2.5 ${className}`}>
      {filters && (
        <div className="rounded-xl border border-border bg-card px-3 py-2.5 flex flex-wrap items-center gap-2">{filters}</div>
      )}
      {(search || summary || actions) && (
        <div className="flex flex-wrap items-center gap-2">
          {search && <div className="relative w-full sm:w-80 max-w-full">{search}</div>}
          {summary && <div className="text-xs text-muted-foreground">{summary}</div>}
          {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
        </div>
      )}
    </div>
  );
}
