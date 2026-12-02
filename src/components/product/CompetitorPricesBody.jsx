import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { friendlyError } from "@/utils/apiErrors";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import { getLatestCompetitorPrices, createCompetitorPrice } from "@/api/commercialClient";
import { useNomenclator } from "@/hooks/useNomenclator";

const hoy = () => new Date().toISOString().slice(0, 10);
const num = (v) => Number(v).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Precios de la competencia de un producto: la última observación de cada competidor, y un formulario para anotar una nueva.
 * Los anotan a mano los comerciales (no hay un reporte del que salgan). Anotar: administración, comerciales y analistas.
 */
export default function CompetitorPricesBody({ codigo }) {
  // Listas de «Validación de Datos»
  const MONEDAS = useNomenclator("moneda").options;
  const { isAdmin, isComercial, isAnalista } = useProcurementUser();
  const { toast } = useToast();
  const qc = useQueryClient();
  const canAdd = isAdmin || isComercial || isAnalista;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ competitor: "", price: "", currency: "USD", observed_on: hoy() });
  const [saving, setSaving] = useState(false);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["competitor-latest", codigo], enabled: !!codigo,
    queryFn: async () => (await getLatestCompetitorPrices([codigo])).get(String(codigo).trim()) ?? [],
    staleTime: 60 * 1000, retry: false,
  });
  const rows = [...(data ?? [])].sort((a, b) => Number(a.price) - Number(b.price));

  const guardar = async () => {
    setSaving(true);
    try {
      await createCompetitorPrice({ product_code: String(codigo).trim(), competitor: f.competitor.trim(), price: Number(f.price), currency: f.currency, observed_on: f.observed_on });
      await qc.invalidateQueries({ queryKey: ["competitor-latest", codigo] });
      toast({ title: "Precio anotado" });
      setOpen(false); setF({ competitor: "", price: "", currency: "USD", observed_on: hoy() });
    } catch (err) { toast({ title: "No se pudo anotar", description: friendlyError(err), variant: "destructive" }); }
    finally { setSaving(false); }
  };

  if (!codigo) return <p className="text-xs text-muted-foreground">Este producto no tiene código.</p>;
  return (
    <div className="space-y-2">
      {isLoading ? <Skeleton className="h-12 w-full" /> : isError ? (
        <p className="text-xs text-muted-foreground">No se pudieron leer los precios de la competencia ({error?.message}).</p>
      ) : rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">Nadie ha anotado precios de la competencia para este producto.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-xs">
            <thead><tr className="bg-muted/50 text-muted-foreground">
              <th className="px-2 py-1.5 text-left font-medium">Competidor</th><th className="px-2 py-1.5 text-right font-medium">Precio</th><th className="px-2 py-1.5 text-right font-medium">Fecha</th>
            </tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id ?? `${r.competitor}-${i}`} className={`border-t border-border/60 ${i === 0 ? "bg-primary/5" : ""}`}>
                  <td className="px-2 py-1.5">{r.competitor}{i === 0 && rows.length > 1 && <span className="ml-1 text-[9px] text-primary">(el más bajo)</span>}</td>
                  <td className="px-2 py-1.5 text-right font-medium tabular-nums">{num(r.price)} {r.currency}</td>
                  <td className="px-2 py-1.5 text-right text-muted-foreground tabular-nums">{String(r.observed_on ?? "").slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canAdd && !open && <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setOpen(true)}><Plus size={12} className="mr-1" />Anotar precio</Button>}
      {canAdd && open && (
        <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/20 p-2">
          <Input placeholder="Competidor" value={f.competitor} onChange={e => setF(p => ({ ...p, competitor: e.target.value }))} className="col-span-2 h-8 text-xs" />
          <Input type="number" min="0" step="0.01" placeholder="Precio" value={f.price} onChange={e => setF(p => ({ ...p, price: e.target.value }))} className="h-8 text-xs" />
          <Select value={f.currency} onValueChange={v => setF(p => ({ ...p, currency: v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{MONEDAS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <Input type="date" value={f.observed_on} onChange={e => setF(p => ({ ...p, observed_on: e.target.value }))} className="h-8 text-xs" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button size="sm" className="h-8 text-xs" disabled={!f.competitor.trim() || !(Number(f.price) > 0) || saving} onClick={guardar}>{saving ? "…" : "Guardar"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
