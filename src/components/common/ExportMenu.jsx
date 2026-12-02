import React from "react";
import { Download, FileText, FileSpreadsheet, FileDown, Loader2, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/**
 * Botón único «Exportar» con las opciones CSV / Excel / PDF. Solo salen las que se pasen.
 *   onCsv / onExcel / onPdf: () => void | Promise    · disabled · loading
 * Se coloca SIEMPRE junto al selector de Columnas (a su izquierda) en la barra de herramientas de cada vista.
 */
export default function ExportMenu({ onCsv, onExcel, onPdf, disabled = false, loading = false, className = "" }) {
  const opciones = [
    onCsv   && { k: "csv",   label: "CSV",              sub: "Texto separado por comas", icon: FileDown,        run: onCsv },
    onExcel && { k: "xlsx",  label: "Excel",            sub: "Hoja de cálculo (.xlsx)",   icon: FileSpreadsheet, run: onExcel },
    onPdf   && { k: "pdf",   label: "PDF",              sub: "Documento para imprimir",   icon: FileText,        run: onPdf },
  ].filter(Boolean);
  if (!opciones.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled || loading} className={`h-9 gap-1.5 text-xs ${className}`} title="Descargar lo que ves, con los filtros aplicados">
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          Exportar
          <ChevronDown size={12} className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {opciones.map(({ k, label, sub, icon: Icon, run }) => (
          <DropdownMenuItem key={k} onSelect={() => { run(); }} className="gap-2.5 cursor-pointer">
            <Icon size={15} className="shrink-0 text-muted-foreground" />
            <span className="flex flex-col leading-tight"><span className="text-sm font-medium">{label}</span><span className="text-[10px] text-muted-foreground">{sub}</span></span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
