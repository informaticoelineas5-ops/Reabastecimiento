import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, ListOrdered, Ship, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import KpiCard from "@/components/common/KpiCard";
import DemoBanner from "@/components/operations/DemoBanner";
import { getSuppliersSummary } from "@/api/operationsClient";

const GROUPS = [
  { value: "comercial",         label: "Por comercial" },
  { value: "category",          label: "Por categoría" },
  { value: "type",              label: "Por tipo" },
  { value: "commercialization", label: "Por comercialización" },
];

/** Cartera de proveedores: el equivalente a las tablas dinámicas «TD C.Prov …» de los comerciales. Los totales los calcula el servidor. */
export function PortfolioPanel() {
  const [group, setGroup] = useState("comercial");
  const { data, isLoading } = useQuery({ queryKey: ["suppliers-summary", group], queryFn: () => getSuppliersSummary(group) });
  const rows = data?.rows ?? [];
  const t = data?.totals ?? {};
  const maxSup = Math.max(1, ...rows.map(r => r.suppliers ?? 0));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10"><Building2 size={18} className="text-primary" /></div>
        <div>
          <h2 className="text-lg font-bold">Cartera de proveedores</h2>
          <p className="text-xs text-muted-foreground">Totales por comercial, categoría, tipo y comercialización</p>
        </div>
      </div>

      {data?.demo && <DemoBanner what="El resumen de la cartera" />}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <KpiCard title="Proveedores" value={t.suppliers ?? 0} icon={Building2} tone="primary" loading={isLoading} />
        <KpiCard title="Activos" value={t.active ?? 0} icon={Users} tone="success" loading={isLoading} />
        <KpiCard title="Operaciones" value={t.operations ?? "—"} icon={Ship} tone="info" loading={isLoading} />
      </div>

      <Tabs value={group} onValueChange={setGroup}>
        <TabsList>{GROUPS.map(g => <TabsTrigger key={g.value} value={g.value}>{g.label}</TabsTrigger>)}</TabsList>
      </Tabs>

      <Card className="overflow-hidden p-0">
        {isLoading ? <div className="space-y-2 p-4">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-8" />)}</div> : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground"><ListOrdered size={22} className="mx-auto mb-2 opacity-60" />Sin datos para agrupar.</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>{GROUPS.find(g => g.value === group)?.label.replace("Por ", "")}</TableHead><TableHead className="w-[40%]">Proveedores</TableHead><TableHead className="text-right">Activos</TableHead><TableHead className="text-right">Operaciones</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(r => (
                <TableRow key={r.key}>
                  <TableCell className="text-sm font-medium">{r.label}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${((r.suppliers ?? 0) / maxSup) * 100}%` }} /></div>
                      <span className="w-8 text-right text-sm tabular-nums">{r.suppliers}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{r.active ?? "—"}</TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{r.operations ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

export default PortfolioPanel;
