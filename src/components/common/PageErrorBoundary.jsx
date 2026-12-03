import React from "react";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportIncident } from "@/api/incidentReporter";

/**
 * Si una pantalla se rompe al dibujarse, en vez de quedar en blanco muestra qué pasó, crea la incidencia automática
 * y ofrece reintentar o volver al inicio. El resto del sistema (barra lateral, cabecera) sigue funcionando.
 * Se reinicia sola al cambiar de pantalla (el Layout le pone `key` por página).
 */
export default class PageErrorBoundary extends React.Component {
  state = { error: null, incident: undefined };   // incident: undefined = registrando · null = no se pudo · { number }

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error, info) {
    reportIncident({
      kind: "pantalla",
      message: error?.message ?? String(error),
      stack: `${error?.stack ?? ""}\n--- componentes ---${info?.componentStack ?? ""}`,
      silencioso: true,
    }).then(incident => { if (this.state.error === error) this.setState({ incident }); });
  }

  render() {
    const { error, incident } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" className="mx-auto mt-16 max-w-lg rounded-xl border border-destructive/30 bg-card p-6 text-center">
        <AlertTriangle className="mx-auto text-destructive" size={28} />
        <h1 className="mt-3 text-lg font-bold">Esta pantalla tuvo un error</h1>
        <p className="mt-1 text-sm text-muted-foreground">Es un fallo del sistema, no de lo que hiciste. El resto del sistema sigue funcionando.</p>
        <p className="mt-3 text-sm">
          {incident === undefined ? "Registrando la incidencia…"
            : incident ? <>Se registró la <strong>incidencia #{incident.number}</strong> y el equipo de guardia ya está avisado.</>
            : <>Si vuelve a pasar, repórtalo con <strong>«Errores y mejoras»</strong> (arriba a la derecha) y di qué estabas haciendo.</>}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button size="sm" variant="outline" onClick={() => this.setState({ error: null, incident: undefined })}><RotateCcw size={14} className="mr-1.5" />Reintentar</Button>
          <Button size="sm" onClick={() => { window.location.hash = "#/"; }}><Home size={14} className="mr-1.5" />Ir al inicio</Button>
        </div>
        <details className="mt-5 text-left text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none">Detalle técnico</summary>
          <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted/50 p-2">{String(error?.message ?? error)}</pre>
        </details>
      </div>
    );
  }
}
