// Pasos de la OPERACIÓN por tipo (BACKEND_2_CAMBIOS_REDISENO_COMPRAS.md §4.1). El valor es el texto exacto de `status`.
// La operación nace al aprobarse la Oferta y empieza en el primer paso de su tipo; se avanza de uno en uno (los
// `optional` se pueden saltar). Salidas para todos: «Desestimada» (final) y «Pospuesta» (vuelve al paso guardado).
// Fuente de los pasos de mipyme/TCP: «Procedimiento de compras a TCP y Mipymes» del protocolo, pasos 4–13 (provisionales).

const IMPORTACION = [
  { value: "Primer pago proveedor",    fase: "Pago" },
  { value: "Producción",               fase: "Producción" },
  { value: "Booking",                  fase: "Embarque" },
  { value: "X salida barco",           fase: "Embarque" },
  { value: "Tránsito",                 fase: "Tránsito" },
  { value: "Def Importadora",          fase: "Importadora" },
  { value: "Contratación Importadora", fase: "Importadora" },
  { value: "Pago Importadora",         fase: "Importadora" },
  { value: "Liberación Importadora",   fase: "Puerto" },
  { value: "Canal Rojo",               fase: "Puerto", optional: true },
  { value: "Extracción",               fase: "Puerto" },
  { value: "Recibido almacén",         fase: "Recibido" },
];
const PLAZA = [
  { value: "X Cargar",                 fase: "Carga" },
  { value: "X Confirmación Recogida",  fase: "Carga" },
  { value: "X Confirmación Entrega",   fase: "Entrega" },
  { value: "Parcial",                  fase: "Entrega", optional: true },
  { value: "Cargado",                  fase: "Recibido" },
];
const MIPYME_TCP = [
  { value: "Pago solicitado",          fase: "Pago" },
  { value: "Pagado",                   fase: "Pago" },
  { value: "Transporte solicitado",    fase: "Recogida" },
  { value: "Compra recogida",          fase: "Recogida" },
  { value: "Recibido almacén",         fase: "Recibido" },
  { value: "Factura entregada",        fase: "Factura" },
];

export const OPERATION_STEPS = { importacion: IMPORTACION, plaza: PLAZA, nacional: PLAZA, mipyme_tcp: MIPYME_TCP };
export const OP_EXIT_FINAL = "Desestimada";
export const OP_EXIT_PAUSE = "Pospuesta";
export const OP_EXITS = [OP_EXIT_FINAL, OP_EXIT_PAUSE];
// Estados retirados de la operación (ahora viven en la Oferta): se muestran como «Pospuesta · revisar»
export const OP_RETIRED = ["Oferta en Proceso", "Negociación proveedor"];

export const stepsFor = (flowType) => OPERATION_STEPS[flowType] ?? IMPORTACION;
export const firstStep = (flowType) => stepsFor(flowType)[0].value;

/** Todos los estados posibles (filtros), sin repetir, en orden. */
export const ALL_OPERATION_STATUSES = [...new Set([
  ...IMPORTACION.map(s => s.value), ...PLAZA.map(s => s.value), ...MIPYME_TCP.map(s => s.value), ...OP_EXITS,
])];

export const stepIndex = (op) => stepsFor(op?.flow_type).findIndex(s => s.value === op?.status);

/** Pasos a los que se puede avanzar: el siguiente y, si es opcional, también el que viene después. */
export function nextSteps(op) {
  const steps = stepsFor(op?.flow_type);
  const i = stepIndex(op);
  if (i < 0 || i >= steps.length - 1) return [];
  const out = [steps[i + 1]];
  if (steps[i + 1].optional && steps[i + 2]) out.push(steps[i + 2]);
  return out;
}

/** Paso anterior (para retroceder, solo admin). */
export function prevStep(op) {
  const steps = stepsFor(op?.flow_type);
  const i = stepIndex(op);
  return i > 0 ? steps[i - 1] : null;
}

export const isFinalStep = (op) => {
  const steps = stepsFor(op?.flow_type);
  return op?.status === steps[steps.length - 1].value;
};

/**
 * Datos que faltan para pasar a `to` (propuesta inicial de §4.2). En producción los devuelve el servidor
 * (`missing_fields_next_step` o un 422 MISSING_FIELDS); esto es solo para avisar antes con el servidor simulado.
 */
export function missingFieldsFor(op, to) {
  const out = [];
  const paid = (op?.payments ?? []).length > 0;
  if (to === "Producción" && !paid) out.push("1.er pago registrado");
  if (to === "Tránsito" && !op?.ets) out.push("ETS (salida)");
  if (to === "Tránsito" && !op?.eta) out.push("ETA (llegada)");
  if (to === "Contratación Importadora" && !op?.importer_id && !op?.importer) out.push("Importadora");
  return out;
}
