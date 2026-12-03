import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ListChecks, Plus, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";
import DemoBanner from "@/components/operations/DemoBanner";
import { friendlyError } from "@/utils/apiErrors";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { useNomenclators } from "@/hooks/useNomenclator";
import { createNomenclator, updateNomenclator } from "@/api/nomenclatorsClient";
import { NOMENCLATOR_LISTS, defaultNomenclatorRows } from "@/data/nomenclators";
import { TIPOS_FLUJO } from "@/data/catalogos";

const GROUPS = [...new Set(NOMENCLATOR_LISTS.map(l => l.group))];
const bySort = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.value.localeCompare(b.value, "es");

/**
 * «Validación de Datos»: las listas desplegables de la hoja V.Datos. Se puede añadir, ordenar y desactivar; no se
 * borra ni se renombra porque los registros guardan el texto. Por ahora solo el admin (el servidor puede abrirlo a
 * otros roles con meta.can_edit sin tocar el front).
 */
export default function DataValidation() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isAdmin } = useProcurementUser();
  const { data, isLoading } = useNomenclators();
  const rows = data?.rows?.length ? data.rows : defaultNomenclatorRows();
  const canEdit = data?.canEdit ?? isAdmin;

  const [sel, setSel] = useState(NOMENCLATOR_LISTS[0].key);
  const [q, setQ] = useState("");
  const [showOff, setShowOff] = useState(false);
  const [nuevo, setNuevo] = useState("");
  const [busy, setBusy] = useState(false);

  const list = NOMENCLATOR_LISTS.find(l => l.key === sel);
  const own = useMemo(() => rows.filter(r => r.list_key === sel).sort(bySort), [rows, sel]);
  const visible = own.filter(r => (showOff || r.is_active !== false) && (!q || r.value.toLowerCase().includes(q.toLowerCase())));
  const count = (key) => rows.filter(r => r.list_key === key && r.is_active !== false).length;
  const offCount = own.filter(r => r.is_active === false).length;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["nomenclators"] });
  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); await refresh(); if (ok) toast({ title: ok }); return true; }
    catch (err) { toast({ title: "No se pudo guardar", description: friendlyError(err), variant: "destructive" }); return false; }
    finally { setBusy(false); }
  };

  const add = async () => {
    const v = nuevo.trim();
    if (!v) return;
    if (own.some(r => r.value.toLowerCase() === v.toLowerCase())) {
      toast({ title: `«${v}» ya está en la lista`, description: "Si está desactivado, actívalo en vez de crearlo de nuevo.", variant: "destructive" });
      return;
    }
    const extra = list.extra === "days" ? { days: null } : list.extra === "flow_type" ? { flow_type: "importacion" } : null;
    if (await run(() => createNomenclator({ list_key: sel, value: v, extra }), `«${v}» añadido`)) setNuevo("");
  };

  // Mover = intercambiar sort_order con el vecino visible (entre activos)
  const move = (r, dir) => {
    const act = own.filter(x => x.is_active !== false);
    const i = act.findIndex(x => x.id === r.id);
    const other = act[i + dir];
    if (!other) return;
    const a = r.sort_order ?? (i + 1) * 10, b = other.sort_order ?? (i + dir + 1) * 10;
    run(async () => {
      await updateNomenclator(r.id, { sort_order: a === b ? b + dir : b });
      await updateNomenclator(other.id, { sort_order: a });
    });
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1400px] 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] mx-auto">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl font-bold"><ListChecks size={20} />Validación de Datos</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Las listas desplegables del sistema, las mismas de la hoja «V.Datos». Aquí se añaden valores nuevos, se ordenan y se
          desactivan. No se borran ni se renombran: los proveedores, ofertas y operaciones guardan ese texto, y un valor
          desactivado deja de salir en las listas pero se sigue viendo donde ya estaba.
        </p>
      </div>
      {data?.demo && <DemoBanner what="Validación de Datos" />}
      {!canEdit && <p className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">Solo el administrador puede cambiar estas listas. Si falta un valor, pídelo con «Errores y mejoras» (arriba a la derecha).</p>}

      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <Card className="h-max p-2 md:sticky md:top-4">
          {GROUPS.map(g => (
            <div key={g} className="mb-2 last:mb-0">
              <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g}</p>
              {NOMENCLATOR_LISTS.filter(l => l.group === g).map(l => (
                <button key={l.key} type="button" onClick={() => { setSel(l.key); setQ(""); setNuevo(""); }}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm transition-colors ${sel === l.key ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted"}`}>
                  <span>{l.label}</span><span className="text-xs tabular-nums text-muted-foreground">{count(l.key)}</span>
                </button>
              ))}
            </div>
          ))}
        </Card>

        <Card className="min-w-0 space-y-3 p-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold">{list.label}</h2>
            <p className="text-xs text-muted-foreground">Se usa en: {list.usedIn}.{list.help ? ` ${list.help}` : ""}</p>
          </div>

          {canEdit && (
            <form className="flex gap-2" onSubmit={e => { e.preventDefault(); add(); }}>
              <Input id="nom-nuevo" aria-label="Valor nuevo" placeholder={`Añadir a «${list.label}»…`} value={nuevo} onChange={e => setNuevo(e.target.value)} className="h-9" />
              <Button type="submit" size="sm" disabled={busy || !nuevo.trim()}><Plus size={14} className="mr-1" />Añadir</Button>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[180px] flex-1">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input id="nom-buscar" aria-label="Buscar en la lista" placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} className="h-9 pl-8" />
            </div>
            {offCount > 0 && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Switch checked={showOff} onCheckedChange={setShowOff} />Mostrar desactivados ({offCount})
              </label>
            )}
          </div>

          {isLoading && !data ? <p className="text-sm text-muted-foreground">Cargando…</p> : visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">{q ? "Ningún valor coincide con la búsqueda." : "La lista está vacía."}</p>
          ) : (
            <ul className="divide-y rounded-lg border overflow-y-auto overscroll-contain max-h-[calc(100dvh-22rem)] min-h-[240px]">
              {visible.map(r => {
                const off = r.is_active === false;
                const actIdx = own.filter(x => x.is_active !== false).findIndex(x => x.id === r.id);
                const actLen = own.filter(x => x.is_active !== false).length;
                return (
                  <li key={r.id} className={`flex flex-wrap items-center gap-3 px-3 py-2 text-sm ${off ? "bg-muted/30" : ""}`}>
                    {canEdit && !off && !q && (
                      <span className="flex flex-col">
                        <button type="button" aria-label={`Subir ${r.value}`} disabled={busy || actIdx === 0} onClick={() => move(r, -1)} className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30"><ArrowUp size={12} /></button>
                        <button type="button" aria-label={`Bajar ${r.value}`} disabled={busy || actIdx === actLen - 1} onClick={() => move(r, 1)} className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30"><ArrowDown size={12} /></button>
                      </span>
                    )}
                    <span className={`min-w-0 flex-1 break-words ${off ? "text-muted-foreground line-through" : ""}`}>{r.value}</span>

                    {list.extra === "days" && (
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        cada
                        <Input type="number" min={1} aria-label={`Días de ${r.value}`} disabled={!canEdit || busy} defaultValue={r.extra?.days ?? ""}
                          onBlur={e => { const d = e.target.value === "" ? null : Math.max(1, parseInt(e.target.value, 10) || 1); if (d !== (r.extra?.days ?? null)) run(() => updateNomenclator(r.id, { extra: { ...(r.extra ?? {}), days: d } }), "Días guardados"); }}
                          className="h-8 w-16 text-right" />
                        días
                      </label>
                    )}
                    {list.extra === "flow_type" && (
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        Operación:
                        <select aria-label={`Tipo de operación de ${r.value}`} disabled={!canEdit || busy} value={r.extra?.flow_type ?? "importacion"}
                          onChange={e => run(() => updateNomenclator(r.id, { extra: { ...(r.extra ?? {}), flow_type: e.target.value } }), "Tipo de operación guardado")}
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground">
                          {TIPOS_FLUJO.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                      </label>
                    )}

                    {canEdit ? (
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Switch checked={!off} disabled={busy} aria-label={off ? `Activar ${r.value}` : `Desactivar ${r.value}`}
                          onCheckedChange={v => run(() => updateNomenclator(r.id, { is_active: v }), v ? `«${r.value}» activado` : `«${r.value}» desactivado`)} />
                        {off ? "Desactivado" : "Activo"}
                      </label>
                    ) : off && <span className="text-xs text-muted-foreground">Desactivado</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
