import React from "react";
import { FlaskConical } from "lucide-react";

/** Aviso de «datos de ejemplo»: se muestra mientras el servidor aún no tiene el módulo y la pantalla usa el simulado. */
export default function DemoBanner({ what = "Este módulo", kind = "missing" }) {
  if (kind === "empty") return (
    <div className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs">
      <FlaskConical size={15} className="mt-0.5 flex-shrink-0 text-warning" />
      <p className="text-foreground">
        <strong>Datos de ejemplo.</strong> Aún no se ha cargado el histórico en el servidor, así que se muestran estos datos de prueba para que veas cómo quedará {what}.
        No son reales y desaparecen en cuanto haya datos reales (por ejemplo, al crear el primero).
      </p>
    </div>
  );
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs">
      <FlaskConical size={15} className="mt-0.5 flex-shrink-0 text-warning" />
      <p className="text-foreground">
        <strong>Datos de ejemplo.</strong> {what} todavía no está disponible en el servidor, así que esta pantalla trabaja con datos
        de prueba guardados en este navegador (no se comparten ni son reales). Cuando el servidor lo publique se conectará sola.
      </p>
    </div>
  );
}
