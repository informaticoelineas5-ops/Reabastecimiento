// Contenedores de una operación de importación y plazos de Mariel (contrato §5). En producción todo esto lo calcula el
// servidor y llega en cada contenedor y en la operación; aquí solo lo usa el servidor simulado (o si el servidor aún no
// manda esos campos). Los plazos cuentan desde la LLEGADA REAL (`actual_arrival_date`); la ETA es solo una guía.

const DAY = 86400000;
const today = () => new Date().toISOString().slice(0, 10);
const diff = (a, b) => Math.round((new Date(a) - new Date(b)) / DAY);
const addDays = (d, n) => new Date(new Date(d).getTime() + n * DAY).toISOString().slice(0, 10);

// Días libres por defecto (protocolo de compras): seco 15/30, congelado 7/10. Cada naviera puede tener los suyos.
export const DEFAULT_TERMS = [
  { shipping_line: "", cargo_type: "seco", extract_days: 15, return_days: 30 },
  { shipping_line: "", cargo_type: "congelado", extract_days: 7, return_days: 10 },
];
export const PORT_WARNING_DAYS = 3;

export const RELEASES = [
  { key: "health_release",        label: "INHEM" },
  { key: "veterinary_release",    label: "Veterinaria" },
  { key: "phytosanitary_release", label: "Fitosanitario" },
  { key: "onure_release",         label: "ONURE" },
];
// Cómo se ve cada valor (como en la hoja: X = cumplido, rojo = pendiente, «-» = no aplica)
export const RELEASE_STATES = [
  { value: "ok", label: "Cumplido", short: "X", tone: "success" },
  { value: "pendiente", label: "Pendiente", short: "!", tone: "destructive" },
  { value: "no_aplica", label: "No aplica", short: "–", tone: "neutral" },
];

// Etapas del contenedor, de menos a más avance. Las 4 últimas son pasos de la operación de importación.
export const CONTAINER_STAGES = ["En tránsito", "En puerto", "Liberación Importadora", "Canal Rojo", "Extracción", "Recibido almacén"];
export const OP_CONTAINER_STEPS = ["Liberación Importadora", "Canal Rojo", "Extracción", "Recibido almacén"];

export function termsFor(container, terms = DEFAULT_TERMS) {
  const cargo = container?.cargo_type || "seco";
  const line = String(container?.shipping_line ?? "").trim().toLowerCase();
  return terms.find(t => String(t.shipping_line ?? "").trim().toLowerCase() === line && line && t.cargo_type === cargo)
    ?? terms.find(t => !String(t.shipping_line ?? "").trim() && t.cargo_type === cargo)
    ?? DEFAULT_TERMS.find(t => t.cargo_type === cargo) ?? DEFAULT_TERMS[0];
}

export function containerStage(c) {
  if (c.received_date) return "Recibido almacén";
  if (c.extraction_date) return "Extracción";
  if (c.red_channel) return "Canal Rojo";
  if (c.release_date) return "Liberación Importadora";
  if (c.actual_arrival_date) return "En puerto";
  return "En tránsito";
}

/** Añade al contenedor los campos que en producción calcula el servidor (§5.2). */
export function enrichContainer(c, terms = DEFAULT_TERMS) {
  const t = termsFor(c, terms);
  const arrived = c.actual_arrival_date || null;
  const hoy = today();
  const extraction_deadline = arrived ? addDays(arrived, t.extract_days) : null;
  const return_deadline = arrived ? addDays(arrived, t.return_days) : null;
  const days_left_extract = arrived && !c.extraction_date ? diff(extraction_deadline, hoy) : null;
  const days_left_return = arrived && !c.return_date ? diff(return_deadline, hoy) : null;
  let port_alert = null;
  if (arrived) {
    if (days_left_extract != null && days_left_extract < 0) port_alert = "overdue_extraction";
    else if (days_left_return != null && days_left_return < 0) port_alert = "overdue_return";
    else if ((days_left_extract != null && days_left_extract <= PORT_WARNING_DAYS) || (days_left_return != null && days_left_return <= PORT_WARNING_DAYS)) port_alert = "warning";
    else port_alert = "ok";
  }
  return {
    ...c, free_days_extract: t.extract_days, free_days_return: t.return_days,
    extraction_deadline, return_deadline, days_left_extract, days_left_return, port_alert,
    days_since_arrival: arrived ? Math.max(0, diff(hoy, arrived)) : null,
    stage: containerStage(c),
  };
}

const ALERT_RANK = { overdue_extraction: 4, overdue_return: 3, warning: 2, ok: 1 };

/** Agregados de la operación a partir de sus contenedores (§4.3 y §5.3). */
export function aggregateContainers(containers = []) {
  if (!containers.length) return { containers_count: 0, containers_received: 0, port_alert: null, eta: null, stage: null, containers_progress: null };
  const pend = containers.filter(c => !c.received_date);
  const worst = containers.map(c => c.port_alert).filter(Boolean).sort((a, b) => (ALERT_RANK[b] ?? 0) - (ALERT_RANK[a] ?? 0))[0] ?? null;
  const etas = pend.map(c => c.eta).filter(Boolean).sort();
  const stageIdx = Math.min(...containers.map(c => CONTAINER_STAGES.indexOf(c.stage ?? containerStage(c))));
  const stage = CONTAINER_STAGES[stageIdx];
  const done = containers.filter(c => CONTAINER_STAGES.indexOf(c.stage ?? containerStage(c)) > stageIdx).length;
  const arrivedPend = pend.filter(c => c.actual_arrival_date).sort((a, b) => a.actual_arrival_date.localeCompare(b.actual_arrival_date))[0];
  return {
    containers_count: containers.length, containers_received: containers.length - pend.length,
    port_alert: worst, eta: etas[0] ?? null, stage,
    containers_progress: { stage, done, total: containers.length },
    days_since_arrival: arrivedPend ? Math.max(0, diff(today(), arrivedPend.actual_arrival_date)) : null,
  };
}

/**
 * Estado de la operación de importación según sus contenedores: desde «Pago Importadora», los pasos 9–12 se derivan de la
 * etapa MENOS avanzada de sus contenedores. Devuelve null si no corresponde cambiarlo.
 */
export function derivedImportStatus(op, agg) {
  if (op?.flow_type !== "importacion" || !agg?.containers_count) return null;
  const order = ["Pago Importadora", ...OP_CONTAINER_STEPS];
  if (order.indexOf(op.status) < 0) return null;   // aún no ha llegado a ese tramo (o está pospuesta/desestimada)
  const target = OP_CONTAINER_STEPS.includes(agg.stage) ? agg.stage : "Pago Importadora";
  return target !== op.status ? target : null;
}
