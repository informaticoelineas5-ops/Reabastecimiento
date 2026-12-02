import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Anchor, Plus, Trash2, Save } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import { listShippingTerms, saveShippingTerms } from "@/api/containersClient";

/**
 * Días libres en Mariel por naviera y tipo de carga (contrato §5.4). La fila sin naviera es el valor por defecto
 * (protocolo: seco 15/30, congelado 7/10). Los edita el administrador.
 */
export default function ShippingTermsPanel({ canEdit }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["shipping-line-terms"], queryFn: listShippingTerms });
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (data?.rows) setRows(data.rows.map(r => ({ ...r }))); }, [data]);

  const set = (i, k) => (e) => setRows(p => p.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)));
  const valid = rows.every(r => Number(r.extract_days) > 0 && Number(r.return_days) >= Number(r.extract_days));
  const save = async () => {
    setSaving(true);
    try {
      await saveShippingTerms(rows);
      await queryClient.invalidateQueries({ queryKey: ["shipping-line-terms"] });
      await queryClient.invalidateQueries({ queryKey: ["operation-containers"] });
      toast({ title: "Días libres guardados" });
    } catch (err) { toast({ title: "No se pudieron guardar", description: friendlyError(err), variant: "destructive" }); }
    finally { setSaving(false); }
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Anchor size={15} className="text-primary" />Días libres en Mariel por naviera</h2>
          <p className="text-xs text-muted-foreground">Cuentan desde el arribo real de cada contenedor. Si una naviera no tiene fila propia se usa la fila «Por defecto». Pasarse genera cobros por estadía o demora.</p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setRows(p => [...p, { shipping_line: "", cargo_type: "seco", extract_days: 15, return_days: 30 }])}><Plus size={13} className="mr-1" />Añadir naviera</Button>
            <Button size="sm" disabled={saving || !valid} onClick={save}><Save size={13} className="mr-1" />{saving ? "Guardando…" : "Guardar"}</Button>
          </div>
        )}
      </div>
      {data?.demo && <p className="text-[11px] text-warning">El servidor aún no tiene esta tabla: los cambios se guardan en este navegador.</p>}
      {isLoading ? <p className="text-xs text-muted-foreground">Cargando…</p> : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Naviera</th>
                <th className="px-3 py-2 text-left font-medium">Carga</th>
                <th className="px-3 py-2 text-right font-medium">Días para extraer</th>
                <th className="px-3 py-2 text-right font-medium">Días para devolver</th>
                {canEdit && <th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="px-3 py-1.5">
                    {canEdit ? <Input className="h-8" aria-label="Naviera" placeholder="Por defecto" value={r.shipping_line ?? ""} onChange={set(i, "shipping_line")} /> : (r.shipping_line || "Por defecto")}
                  </td>
                  <td className="px-3 py-1.5">
                    {canEdit
                      ? <select aria-label="Tipo de carga" className="h-8 rounded-md border border-input bg-background px-2 text-sm" value={r.cargo_type} onChange={set(i, "cargo_type")}><option value="seco">Seco</option><option value="congelado">Refrigerado / congelado</option></select>
                      : (r.cargo_type === "congelado" ? "Refrigerado / congelado" : "Seco")}
                  </td>
                  <td className="px-3 py-1.5 text-right">{canEdit ? <Input type="number" min="1" aria-label="Días para extraer" className="ml-auto h-8 w-20 text-right" value={r.extract_days} onChange={set(i, "extract_days")} /> : r.extract_days}</td>
                  <td className="px-3 py-1.5 text-right">{canEdit ? <Input type="number" min="1" aria-label="Días para devolver" className="ml-auto h-8 w-20 text-right" value={r.return_days} onChange={set(i, "return_days")} /> : r.return_days}</td>
                  {canEdit && (
                    <td className="px-2 text-right">
                      <button type="button" aria-label="Quitar fila" disabled={!String(r.shipping_line ?? "").trim()} title={!String(r.shipping_line ?? "").trim() ? "La fila por defecto no se puede quitar" : undefined}
                        className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30" onClick={() => setRows(p => p.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!valid && <p className="text-xs text-destructive">Los días deben ser mayores que cero y los de devolver, iguales o mayores que los de extraer.</p>}
    </Card>
  );
}
