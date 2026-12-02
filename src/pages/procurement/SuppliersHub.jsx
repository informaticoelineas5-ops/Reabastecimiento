import React from "react";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import Suppliers from "./Suppliers";
import { PortfolioPanel } from "./SupplierPortfolio";
import CreditsPanel from "@/components/procurement/CreditsPanel";

const TABS = [
  { value: "lista",    label: "Proveedores" },
  { value: "cartera",  label: "Resumen de cartera" },
  { value: "creditos", label: "Créditos a favor" },
];

/** Proveedores y todo lo que cuelga de ellos: el resumen de la cartera y los créditos a favor, en pestañas de una sola pantalla. */
export default function SuppliersHub() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(t => t.value === params.get("tab")) ? params.get("tab") : "lista";
  const go = (v) => setParams(v === "lista" ? {} : { tab: v }, { replace: true });
  return (
    <Tabs value={tab} onValueChange={go}>
      <div className="mx-auto max-w-[1400px] 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] px-4 pt-4 md:px-6 md:pt-6">
        <TabsList>{TABS.map(t => <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>)}</TabsList>
      </div>
      <TabsContent value="lista" className="mt-0"><Suppliers /></TabsContent>
      <TabsContent value="cartera" className="mt-0"><div className="mx-auto max-w-[1100px] 2xl:max-w-[1400px] p-4 md:p-6"><PortfolioPanel /></div></TabsContent>
      <TabsContent value="creditos" className="mt-0"><div className="mx-auto max-w-[1400px] 2xl:max-w-[1800px] p-4 md:p-6"><CreditsPanel /></div></TabsContent>
    </Tabs>
  );
}
