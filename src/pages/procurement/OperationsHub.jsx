import React from "react";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import Operations from "./Operations";
import ImportersPanel from "@/components/operations/ImportersPanel";

const TABS = [
  { value: "operaciones", label: "Operaciones" },
  { value: "importadoras", label: "Importadoras" },
];

/** Operaciones de compra y el catálogo de importadoras con las que se tramitan. */
export default function OperationsHub() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(t => t.value === params.get("tab")) ? params.get("tab") : "operaciones";
  const go = (v) => setParams(v === "operaciones" ? {} : { tab: v }, { replace: true });
  return (
    <Tabs value={tab} onValueChange={go}>
      <div className="mx-auto max-w-[1500px] 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] px-4 pt-4 md:px-6 md:pt-6">
        <TabsList>{TABS.map(t => <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>)}</TabsList>
      </div>
      <TabsContent value="operaciones" className="mt-0"><Operations /></TabsContent>
      <TabsContent value="importadoras" className="mt-0"><div className="mx-auto max-w-[1500px] 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] p-4 md:p-6"><ImportersPanel /></div></TabsContent>
    </Tabs>
  );
}
