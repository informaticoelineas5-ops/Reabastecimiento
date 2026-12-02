import React from "react";
import { Anchor } from "lucide-react";
import { cn } from "@/lib/utils";
import { PORT_ALERTS, toneClass } from "@/data/catalogos";

/** Semáforo de Mariel. El valor (`port_alert`) y los días vienen calculados del servidor. */
export default function PortAlertBadge({ alert, days, className }) {
  const cfg = PORT_ALERTS[alert];
  if (!cfg) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", toneClass(cfg.tone), className)}>
      <Anchor size={11} />{cfg.label}{days != null ? ` · ${days} d` : ""}
    </span>
  );
}
