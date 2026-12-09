import React, { useState } from "react";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Container, Plus, Pencil, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import PortAlertBadge from "@/components/operations/PortAlertBadge";
import { RELEASES, RELEASE_STATES } from "@/utils/containerFlow";
import { toneClass } from "@/data/catalogos";
import { useNomenclator } from "@/hooks/useNomenclator";

const fmt = (d) => { try { return d ? format(parseISO(String(d).slice(0, 10)), "d MMM yy", { locale: es }) : "—"; } catch { return d || "—"; } };
const sel = "mt-1 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm";
const EMPTY = { container_number: "", bl_number: "", shipping_line: "", cargo_type: "seco", etd: "", eta: "", actual_arrival_date: "",
  release_date: "", red_channel: false, extraction_date: "", return_date: "", destination_warehouse: "", received_date: "", notes: "",
  health_release: "pendiente", veterinary_release: "pendiente", phytosanitary_release: "pendiente", onure_release: "pendiente" };
const DATES = [
  ["etd", "ETD (salida)"], ["eta", "ETA (guía)"], ["actual_arrival_date", "Arribo real *"],
  ["release_date", "Liberado por la importadora"], ["extraction_date", "Extraído de Mariel"], ["return_date", "Vacío devuelto a la naviera"],
  ["received_date", "Recibido en almacén"],
];
// Columnas que se ven al desplazar la tabla a la derecha; Contenedor y acciones quedan fijas.
const EXTRA_DATES = [
  ["etd", "ETD (salida)"], ["release_date", "Liberado"], ["extraction_date", "Extraído de Mariel"],
  ["received_date", "Recibido en almacén"], ["return_date", "Vacío devuelto"],
];
const STICKY_L = "sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--border)]";
const STICKY_R = "sticky right-0 z-10 shadow-[inset_1px_0_0_var(--border)]";
const nextRelease =(v) => (v === "pendiente" ? "ok" : v === "ok" ? "no_aplica" : "pendiente");

function Plazo({ c }) {
  if (!c.actual_arrival_date) return <span className="text-xs text-muted-foreground">Sin arribo real{c.eta ? ` · ETA ${fmt(c.eta)}` : ""}</span>;
  const parts = [];
  if (c.days_left_extract != null) parts.push(c.days_left_extract < 0 ? `extracción vencida hace ${-c.days_left_extract} d` : `${c.days_left_extract} d para extraer`);
  if (c.days_left_return != null) parts.push(c.days_left_return < 0 ? `devolución vencida hace ${-c.days_left_return} d` : `${c.days_left_return} d para devolver`);
  return (
    <div className="space-y-0.5">
      {c.port_alert && c.port_alert !== "ok" ? <PortAlertBadge alert={c.port_alert} /> : <span className="text-xs text-success">En plazo</span>}
      <p className="text-[11px] text-muted-foreground">{parts.join(" · ") || "Completado"}</p>
    </div>
  );
}

/**
 * Contenedores de una operación de importación (contrato §5). Cada uno lleva su BL, naviera, arribo real, liberaciones y
 * plazos de Mariel, que cuentan desde el arribo real. `onCreate/onUpdate/onDelete` hacen el cambio y recargan.
 */
export default function ContainersPanel({ rows = [], canEdit, busy, onCreate, onUpdate, onDelete, demo, freeDaysNote }) {
  // Listas de «Validación de Datos»
  const ALMACENES_DESTINO = useNomenclator("almacen").options;
  const [edit, setEdit] = useState(null);   // { id?, ...campos }
  const [confirmDel, setConfirmDel] = useState(null);
  const set = (k) => (e) => setEdit(p => ({ ...p, [k]: e?.target ? (e.target.type === "checkbox" ? e.target.checked : e.target.value) : e }));
  const save = async () => {
    const body = Object.fromEntries(Object.entries(edit).filter(([k]) => k in EMPTY).map(([k, v]) => [k, v === "" ? null : v]));
    const ok = edit.id ? await onUpdate(edit.id, body) : await onCreate(body);
    if (ok !== false) setEdit(null);
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Container size={15} />Contenedores ({rows.length})</h2>
        {canEdit && <Button size="sm" variant="outline" disabled={busy} onClick={() => setEdit({ ...EMPTY })}><Plus size={13} className="mr-1" />Añadir contenedor</Button>}
      </div>
      <p className="text-xs text-muted-foreground">
        Los plazos de Mariel cuentan desde el <strong>arribo real</strong> de cada contenedor; la ETA solo es una guía. {freeDaysNote}
        {demo && " Los contenedores se guardan en este navegador hasta que el servidor los publique."}
      </p>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">Esta operación aún no tiene contenedores registrados.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-max min-w-full text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className={`${STICKY_L} bg-muted px-3 py-2 text-left font-medium`}>Contenedor · BL</th>
                <th className="whitespace-nowrap px-3 py-2 text-left font-medium">Naviera · carga</th>
                <th className="whitespace-nowrap px-3 py-2 text-left font-medium">Arribo real</th>
                <th className="px-3 py-2 text-left font-medium">Liberaciones</th>
                <th className="px-3 py-2 text-left font-medium">Etapa</th>
                <th className="px-3 py-2 text-left font-medium">Mariel</th>
                {EXTRA_DATES.map(([k, l]) => <th key={k} className="whitespace-nowrap px-3 py-2 text-left font-medium">{l}</th>)}
                <th className="whitespace-nowrap px-3 py-2 text-left font-medium">Almacén de destino</th>
                <th className="px-3 py-2 text-left font-medium">Notas</th>
                {canEdit && <th className={`${STICKY_R} w-20 bg-muted px-2 py-2`} />}
              </tr>
            </thead>
            <tbody>
              {rows.map(c => (
                <tr key={c.id} className="border-t align-top">
                  <td className={`${STICKY_L} bg-card px-3 py-2`}><p className="font-mono text-xs font-semibold">{c.container_number}</p><p className="font-mono text-[11px] text-muted-foreground">{c.bl_number || "Sin BL"}</p></td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{c.shipping_line || "—"}<p className="text-muted-foreground">{c.cargo_type === "congelado" ? "Refrigerado / congelado" : "Seco"}</p></td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">{fmt(c.actual_arrival_date)}{c.eta && <p className="text-muted-foreground">ETA {fmt(c.eta)}</p>}</td>
                  <td className="min-w-[240px] px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {RELEASES.map(r => {
                        const stv = RELEASE_STATES.find(x => x.value === (c[r.key] ?? "pendiente")) ?? RELEASE_STATES[1];
                        return (
                          <button key={r.key} type="button" disabled={!canEdit || busy} title={`${r.label}: ${stv.label}${canEdit ? " · pulsa para cambiar" : ""}`}
                            onClick={() => onUpdate(c.id, { [r.key]: nextRelease(c[r.key] ?? "pendiente") })}
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${toneClass(stv.tone)} disabled:cursor-default`}>
                            {r.label} {stv.short}
                          </button>
                        );
                      })}
                      {c.red_channel && <span className="rounded border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">Canal rojo</span>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{c.stage}{c.received_date && <p className="text-muted-foreground">{fmt(c.received_date)}</p>}</td>
                  <td className="whitespace-nowrap px-3 py-2"><Plazo c={c} /></td>
                  {EXTRA_DATES.map(([k]) => <td key={k} className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">{fmt(c[k])}</td>)}
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{c.destination_warehouse || "—"}</td>
                  <td className="max-w-[260px] px-3 py-2 text-xs text-muted-foreground">{c.notes || "—"}</td>
                  {canEdit && (
                    <td className={`${STICKY_R} whitespace-nowrap bg-card px-2 py-2 text-right`}>
                      <button type="button" aria-label={`Editar ${c.container_number}`} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => setEdit({ ...EMPTY, ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v ?? (k === "red_channel" ? false : "")])) })}><Pencil size={14} /></button>
                      <button type="button" aria-label={`Quitar ${c.container_number}`} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirmDel(c)}><Trash2 size={14} /></button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Alta / edición */}
      <Dialog open={!!edit} onOpenChange={(o) => { if (!o && !busy) setEdit(null); }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{edit?.id ? `Contenedor ${edit.container_number}` : "Añadir contenedor"}</DialogTitle>
            <DialogDescription>Los plazos de Mariel se calculan con el arribo real, la naviera y el tipo de carga.</DialogDescription>
          </DialogHeader>
          {edit && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label htmlFor="ct-num" className="text-xs font-medium text-muted-foreground">Número de contenedor *</label><Input id="ct-num" className="mt-1 font-mono" value={edit.container_number} onChange={set("container_number")} /></div>
                <div><label htmlFor="ct-bl" className="text-xs font-medium text-muted-foreground">BL</label><Input id="ct-bl" className="mt-1 font-mono" value={edit.bl_number} onChange={set("bl_number")} /></div>
                <div><label htmlFor="ct-line" className="text-xs font-medium text-muted-foreground">Naviera</label><Input id="ct-line" className="mt-1" value={edit.shipping_line} onChange={set("shipping_line")} /></div>
                <div>
                  <label htmlFor="ct-cargo" className="text-xs font-medium text-muted-foreground">Tipo de carga</label>
                  <select id="ct-cargo" className={sel} value={edit.cargo_type || "seco"} onChange={set("cargo_type")}>
                    <option value="seco">Seco</option><option value="congelado">Refrigerado / congelado</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {DATES.map(([k, l]) => (
                  <div key={k}><label htmlFor={`ct-${k}`} className="text-xs font-medium text-muted-foreground">{l}</label><Input id={`ct-${k}`} type="date" className="mt-1" value={String(edit[k] ?? "").slice(0, 10)} onChange={set(k)} /></div>
                ))}
                <div>
                  <label htmlFor="ct-wh" className="text-xs font-medium text-muted-foreground">Almacén de destino</label>
                  <select id="ct-wh" className={sel} value={edit.destination_warehouse || ""} onChange={set("destination_warehouse")}>
                    <option value="">—</option>{[...new Set([edit.destination_warehouse, ...ALMACENES_DESTINO].filter(Boolean))].map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                {RELEASES.map(r => (
                  <div key={r.key}>
                    <label htmlFor={`ct-${r.key}`} className="text-xs font-medium text-muted-foreground">{r.label}</label>
                    <select id={`ct-${r.key}`} className={sel} value={edit[r.key] || "pendiente"} onChange={set(r.key)}>
                      {RELEASE_STATES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <label className="flex cursor-pointer select-none items-center gap-2 text-sm"><input type="checkbox" className="rounded" checked={!!edit.red_channel} onChange={set("red_channel")} />Cayó en canal rojo</label>
              <div><label htmlFor="ct-notes" className="text-xs font-medium text-muted-foreground">Notas</label><Input id="ct-notes" className="mt-1" value={edit.notes ?? ""} onChange={set("notes")} /></div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" disabled={busy} onClick={() => setEdit(null)}>Cancelar</Button>
                <Button size="sm" disabled={busy || !String(edit.container_number ?? "").trim()} onClick={save}>{busy ? "Guardando…" : "Guardar"}</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmDel} onOpenChange={(o) => { if (!o) setConfirmDel(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>¿Quitar el contenedor {confirmDel?.container_number}?</DialogTitle>
            <DialogDescription>Se borra de esta operación con todas sus fechas.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmDel(null)}>Volver</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={async () => { if (await onDelete(confirmDel.id) !== false) setConfirmDel(null); }}>Quitar</Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
