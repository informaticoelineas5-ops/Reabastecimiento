import React, { useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card } from "@/components/ui/card";
import CountUp from "@/components/common/CountUp";
import { cn } from "@/lib/utils";

const TONES = {
  primary:     "bg-primary/10 text-primary",
  success:     "bg-success/10 text-success",
  warning:     "bg-warning/15 text-warning",
  destructive: "bg-destructive/10 text-destructive",
  info:        "bg-info/10 text-info",
  neutral:     "bg-secondary text-secondary-foreground",
};

/**
 * Tarjeta de indicador (KPI) común a los paneles.
 *   value:  número (cuenta hasta él y parpadea en verde/rojo si cambia con datos nuevos) o texto ya formateado.
 *   delta:  { text: "+12 %", dir: "up" | "down" | "flat", good?: boolean } — por defecto subir es bueno; con good={false} subir se pinta de rojo.
 *   onClick: la vuelve pulsable (p. ej. para filtrar).
 */
export default function KpiCard({ title, value, icon: Icon, tone = "primary", subtitle, delta, onClick, loading }) {
  // Cuando el número cambia después de la primera carga, parpadea: verde si sube, rojo si baja
  const prev = useRef(null);
  const [flash, setFlash] = useState(null);
  useEffect(() => {
    if (typeof value !== "number") return undefined;
    const before = prev.current;
    prev.current = value;
    if (before == null || before === value) return undefined;
    setFlash(value > before ? "tick-up" : "tick-down");
    const t = setTimeout(() => setFlash(null), 1100);
    return () => clearTimeout(t);
  }, [value]);

  const DeltaIcon = delta?.dir === "up" ? ArrowUpRight : delta?.dir === "down" ? ArrowDownRight : Minus;
  const deltaGood = delta ? (delta.dir === "flat" ? null : (delta.dir === "up") === (delta.good !== false)) : null;
  const Wrapper = onClick ? "button" : "div";

  return (
    <Card className="p-0 overflow-hidden">
      <Wrapper
        type={onClick ? "button" : undefined}
        onClick={onClick}
        className={cn(
          "w-full text-left p-4 flex items-start justify-between gap-3",
          onClick && "cursor-pointer transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        )}
      >
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <p className={cn("mt-1 text-2xl font-bold leading-tight tabular-nums text-foreground", flash)}>
            {loading ? <span className="inline-block h-7 w-14 rounded bg-muted animate-pulse align-middle" />
              : typeof value === "number" ? <CountUp value={value} /> : value}
          </p>
          {(delta || subtitle) && (
            <div className="mt-1.5 flex items-center gap-2 flex-wrap">
              {delta && (
                <span className={cn(
                  "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-semibold",
                  deltaGood === null ? "bg-muted text-muted-foreground" : deltaGood ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive",
                )}>
                  <DeltaIcon size={12} />{delta.text}
                </span>
              )}
              {subtitle && <span className="text-xs text-muted-foreground">{subtitle}</span>}
            </div>
          )}
        </div>
        {Icon && (
          <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center flex-shrink-0", TONES[tone] ?? TONES.primary)}>
            <Icon size={20} />
          </div>
        )}
      </Wrapper>
    </Card>
  );
}
