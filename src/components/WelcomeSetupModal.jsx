import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/use-toast";
import AlmacenSearchSelect from "@/components/common/AlmacenSearchSelect";
import { fetchAlmacenes } from "@/api/externalSupabaseClient";
import { saveUserPreferences, SELECTABLE_INDICES, DEFAULT_SELECTED_INDICES } from "@/api/userPreferencesClient";
import { friendlyError } from "@/utils/apiErrors";
import { Sparkles, Warehouse, LineChart, PackageSearch, ClipboardList, Bell, ChevronDown, CheckCircle2, Loader2 } from "lucide-react";

// Lo que hace cada índice, en palabras simples (los 3 recomendados van primero)
const INDEX_HELP = {
  prom_ventas_diario_mayor_0:     "Lo que se vende por día, contando solo los días con ventas. Es el principal.",
  prom_ventas_diario_top_max_2:   "Lo que se vende por día en los días de mejores ventas.",
  prom_ventas_diario_ult_1_mes:   "Lo que se vende por día en el último mes: refleja el momento actual.",
  prom_ventas_diario_todos:       "Promedio de todos los días, también los que no se vendió nada.",
  prom_ventas_diario_no_festivas: "Promedio en días normales (sin fiestas).",
  prom_ventas_diario_festivas:    "Promedio en días festivos.",
  prom_ventas_diario_nom_dic:     "Promedio en noviembre y diciembre.",
  prom_ventas_diario_14_feb:      "Promedio en el 14 de febrero.",
  prom_ventas_diario_madres:      "Promedio en el Día de las Madres.",
  prom_ventas_diario_ult_7_dias:  "Lo que se vendió por día en la última semana.",
  prom_ventas_diario_ult_15_dias: "Lo que se vendió por día en los últimos 15 días.",
  prom_ventas_diario_ult_3_mes:   "Lo que se vendió por día en los últimos 3 meses.",
  prom_ventas_diario_ult_6_mes:   "Lo que se vendió por día en los últimos 6 meses.",
};
const RECOMENDADOS = new Set(DEFAULT_SELECTED_INDICES);

/** Primera entrada: da la bienvenida y pide elegir almacenes e índices. Después se cambia desde «Índices de Ventas». */
export default function WelcomeSetupModal({ open, userName, onLater }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [almacenes, setAlmacenes] = useState([]);
  const [indices, setIndices] = useState(DEFAULT_SELECTED_INDICES);
  const [verTodos, setVerTodos] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: opciones = [], isLoading: cargando, error: errorAlmacenes, refetch, isFetching } = useQuery({
    queryKey: ["ext-almacenes"], queryFn: fetchAlmacenes, staleTime: 10 * 60 * 1000, enabled: open, retry: 1, meta: { silent: true },
  });

  const toggle = (key) => setIndices(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  const lista = SELECTABLE_INDICES.filter(i => verTodos || RECOMENDADOS.has(i.key));
  const puedeGuardar = almacenes.length > 0 && indices.length > 0 && !saving;

  const guardar = async () => {
    setSaving(true);
    try {
      await saveUserPreferences({ almacenes, suministradores: [], selected_indices: indices });
      await queryClient.invalidateQueries({ queryKey: ["user-preferences"] });
      toast({ title: "¡Todo listo!", description: "Tu configuración quedó guardada. Ya puedes empezar a trabajar." });
      onLater?.(true);
    } catch (err) {
      toast({ title: "No se pudo guardar tu configuración", description: friendlyError(err, "guardar la configuración"), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onLater?.(false); }}>
      <DialogContent className="max-w-2xl max-h-[92vh] p-0 gap-0 overflow-hidden flex flex-col">
        {/* Cabecera de bienvenida */}
        <div className="relative px-6 pt-7 pb-6 bg-gradient-to-br from-primary/20 via-primary/10 to-transparent border-b border-border">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg shadow-primary/30 shrink-0">
              <Sparkles size={22} />
            </div>
            <div>
              <DialogTitle className="text-xl font-bold leading-tight">
                {userName ? `¡Te damos la bienvenida, ${userName}!` : "¡Te damos la bienvenida!"}
              </DialogTitle>
              <DialogDescription className="text-sm mt-1 text-foreground/70">
                Esta es la web de <strong>Reabastecimiento</strong> de Mercado Elíneas. Te ayuda a saber qué productos se están acabando, a quién pedírselos y a seguir cada pedido hasta que llega.
              </DialogDescription>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            {[
              [PackageSearch, "Ves qué reabastecer", "Productos agotados o por agotarse, según lo que vendes."],
              [ClipboardList, "Haces tus pedidos", "Desde el catálogo del proveedor hasta que lo recibes."],
              [Bell, "Te avisamos", "Contactos pendientes y catálogos con productos urgentes."],
            ].map(([Icon, t, d]) => (
              <div key={t} className="rounded-lg border border-border/60 bg-card/60 px-3 py-2">
                <p className="font-semibold flex items-center gap-1.5"><Icon size={13} className="text-primary" /> {t}</p>
                <p className="text-muted-foreground mt-0.5">{d}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Configuración */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-6">
          <p className="text-sm">Para empezar solo necesitamos <strong>dos cosas</strong>. Te toma un minuto, y luego puedes cambiarlas cuando quieras.</p>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <span className="h-5 w-5 rounded-full bg-primary text-primary-foreground text-[11px] flex items-center justify-center">1</span>
              <Warehouse size={14} className="text-primary" /> ¿Qué almacenes gestionas?
            </h3>
            <p className="text-xs text-muted-foreground">
              Son los almacenes de los que verás productos, alertas y ventas. Busca por nombre o por código (por ejemplo 593 o 1053) y marca todos los que necesites.
            </p>
            <AlmacenSearchSelect options={opciones} value={almacenes} onChange={setAlmacenes} loading={cargando} placeholder="Buscar almacén por nombre o código…" />
            {errorAlmacenes && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 space-y-1.5">
                <p className="text-xs font-medium text-destructive">No se pudieron cargar los almacenes. {friendlyError(errorAlmacenes, "cargar los almacenes")}</p>
                <p className="text-[11px] text-muted-foreground">Si el problema sigue, avisa a soporte y envíales este detalle técnico:</p>
                <code className="block text-[10px] break-all rounded bg-muted px-2 py-1">{String(errorAlmacenes.message ?? errorAlmacenes)}</code>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => refetch()} disabled={isFetching}>{isFetching ? "Reintentando…" : "Reintentar"}</Button>
              </div>
            )}
            {!errorAlmacenes && almacenes.length === 0 && <p className="text-[11px] text-warning ">Elige al menos un almacén para continuar.</p>}
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <span className="h-5 w-5 rounded-full bg-primary text-primary-foreground text-[11px] flex items-center justify-center">2</span>
              <LineChart size={14} className="text-primary" /> ¿Cómo calculamos lo que se vende?
            </h3>
            <p className="text-xs text-muted-foreground">
              Los <strong>índices</strong> son promedios de venta diaria. Con ellos el sistema calcula cuántos días le quedan a cada producto y cuánto conviene pedir.
              Ya marcamos los <strong>3 recomendados</strong>; si tienes dudas, déjalos así.
            </p>
            <div className="rounded-lg border border-border divide-y divide-border/60">
              {lista.map(({ key, label }) => (
                <label key={key} className="flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-muted/30">
                  <Checkbox checked={indices.includes(key)} onCheckedChange={() => toggle(key)} className="mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium flex items-center gap-2">
                      {label}
                      {RECOMENDADOS.has(key) && <span className="text-[9px] font-semibold uppercase tracking-wide rounded-full bg-primary/10 text-primary px-1.5 py-0.5">Recomendado</span>}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{INDEX_HELP[key]}</p>
                  </div>
                </label>
              ))}
            </div>
            <button type="button" onClick={() => setVerTodos(v => !v)} className="text-xs text-primary hover:underline flex items-center gap-1">
              <ChevronDown size={12} className={verTodos ? "rotate-180 transition-transform" : "transition-transform"} />
              {verTodos ? "Mostrar solo los recomendados" : `Ver los ${SELECTABLE_INDICES.length - RECOMENDADOS.size} índices restantes`}
            </button>
          </section>
        </div>

        {/* Pie */}
        <div className="px-6 py-4 border-t border-border bg-muted/30 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-muted-foreground max-w-[340px]">
            Podrás cambiar esto cuando quieras en <strong>Índices de Ventas</strong>, en el menú de la izquierda.
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => onLater?.(false)} disabled={saving}>Lo haré más tarde</Button>
            <Button size="sm" onClick={guardar} disabled={!puedeGuardar}>
              {saving ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <CheckCircle2 size={14} className="mr-1.5" />}
              {saving ? "Guardando…" : "Guardar y empezar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
