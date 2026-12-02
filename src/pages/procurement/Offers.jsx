import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useProcurementUser } from "@/hooks/useProcurementUser";
import AllOffersTab from "@/components/procurement/AllOffersTab";
import NewOfferDialog from "@/components/procurement/NewOfferDialog";
import CatalogProductSearch from "@/components/procurement/CatalogProductSearch";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet, Plus } from "lucide-react";

// Vista de todos los catálogos (listas de precios) de los proveedores. Desde aquí también se registra uno nuevo.
// La ruta y el recurso de la API siguen llamándose «offers» / «supplier-offers»: solo cambia el nombre en pantalla.
export default function Offers() {
  const { isAuditor } = useProcurementUser();
  const [creating, setCreating] = useState(false);
  const { data: suppliers = [] } = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => base44.entities.Supplier.list("name", 500),
  });

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-7xl 2xl:max-w-[1800px] min-[2400px]:max-w-[2600px] mx-auto">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><FileSpreadsheet size={20} /></div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight">Catálogos de proveedores</h1>
          <p className="text-sm text-muted-foreground">Los catálogos y listas de precios de tus proveedores. Abre uno para cargar sus productos, asociarlos y armar el pedido.</p>
        </div>
        {!isAuditor && (
          <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}><Plus size={15} className="mr-1.5" /> Registrar catálogo</Button>
        )}
      </div>
      <CatalogProductSearch />
      <AllOffersTab />
      <NewOfferDialog open={creating} onClose={() => setCreating(false)} suppliers={suppliers} />
    </div>
  );
}
