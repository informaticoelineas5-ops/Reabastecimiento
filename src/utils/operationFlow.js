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
  if (to === "Tránsito") {
    // En importación la ETS/ETA de la operación las calcula el servidor desde los contenedores (ETD/ETA de cada uno)
    if (op?.flow_type === "importacion") { if (!op?.ets) out.push("containers.etd"); }
    else {
      if (!op?.ets) out.push("ETS (salida)");
      if (!op?.eta) out.push("ETA (llegada)");
    }
  }
  if (to === "Contratación Importadora" && !op?.importer_id && !op?.importer) out.push("Importadora");
  return out;
}

/** Qué significa cada dato que pide el servidor para avanzar, dónde se rellena y cómo. */
const FIELD_HELP = {
  payments:        { label: "Primer pago al proveedor", how: "En «Pagos», pulsa «+ Cuota» y registra lo que ya se pagó.", target: "op-pagos" },
  "1.er pago registrado": { label: "Primer pago al proveedor", how: "En «Pagos», pulsa «+ Cuota» y registra lo que ya se pagó.", target: "op-pagos" },
  payment_terms:   { label: "Condición de pago", how: "Elígela en «Pagos».", target: "op-pagos" },
  ets:             { label: "ETS (fecha de salida)", how: "Rellénala en «Seguimiento logístico» (la de la operación, aunque los contenedores ya tengan la suya) y pulsa «Guardar».", target: "op-logistica" },
  "ETS (salida)":  { label: "ETS (fecha de salida)", how: "Rellénala en «Seguimiento logístico» (la de la operación, aunque los contenedores ya tengan la suya) y pulsa «Guardar».", target: "op-logistica" },
  eta:             { label: "ETA (fecha de llegada)", how: "Rellénala en «Seguimiento logístico» (la de la operación, aunque los contenedores ya tengan la suya) y pulsa «Guardar».", target: "op-logistica" },
  "ETA (llegada)": { label: "ETA (fecha de llegada)", how: "Rellénala en «Seguimiento logístico» (la de la operación, aunque los contenedores ya tengan la suya) y pulsa «Guardar».", target: "op-logistica" },
  importer_id:     { label: "Importadora", how: "Elígela en «Seguimiento logístico» y guarda.", target: "op-logistica" },
  importer:        { label: "Importadora", how: "Elígela en «Seguimiento logístico» y guarda.", target: "op-logistica" },
  Importadora:     { label: "Importadora", how: "Elígela en «Seguimiento logístico» y guarda.", target: "op-logistica" },
  forwarder:       { label: "Transportista / naviera", how: "Rellénalo en «Seguimiento logístico» y guarda.", target: "op-logistica" },
  "containers.etd": { label: "ETD (fecha de salida) en al menos un contenedor", how: "En «Contenedores», edita el contenedor y pon su ETD (salida). La ETS de la operación se calcula sola con la más temprana.", target: "op-contenedores" },
  containers:      { label: "Al menos un contenedor", how: "Pulsa «Añadir contenedor».", target: "op-contenedores" },
  destination_warehouse: { label: "Almacén de destino", how: "Elígelo en «Seguimiento logístico» y guarda.", target: "op-logistica" },
  legal_signed_date:    { label: "Fecha en que Jurídico firmó el contrato con la importadora", how: "Ponla en «Seguimiento logístico» → «Contrato firmado por Jurídico» y pulsa «Guardar».", target: "op-logistica" },
  legal_submitted_date: { label: "Fecha en que se presentó el contrato a Jurídico", how: "Ponla en «Seguimiento logístico» → «Contrato presentado a Jurídico» y pulsa «Guardar».", target: "op-logistica" },
  received_date:   { label: "Fecha de recibido en almacén", how: "Rellénala en «Seguimiento logístico» y guarda.", target: "op-logistica" },
};
// Si el servidor pide un dato que la web aún no conoce, no se enseña el nombre técnico tal cual
export const fieldHelp = (code) => FIELD_HELP[code] ?? { label: "Un dato que pide el servidor", how: `Avisa a soporte: falta el dato «${code}» y la web aún no sabe dónde pedirlo.` };

/** Campos que faltan según un error 422 MISSING_FIELDS del servidor (o null si el error es de otro tipo). */
export function missingFromError(err) {
  if (err?.code !== "MISSING_FIELDS" && !/faltan datos/i.test(err?.userMessage ?? "")) return null;
  const d = err?.details;
  if (Array.isArray(d?.fields)) return d.fields;
  const list = Array.isArray(d) ? d : Array.isArray(d?.issues) ? d.issues : [];
  const out = list.map(x => typeof x === "string" ? x : x.path ? [].concat(x.path).join(".") : x.field).filter(Boolean);
  return out.length ? out : null;
}

/** Explicación corta de cada paso (los nombres con «X» vienen de la hoja BD OP: «X» = «por», pendiente de). */
const STEP_HINT = {
  "Primer pago proveedor": "Pendiente de hacer el primer pago al proveedor",
  "Producción": "El proveedor está fabricando o preparando la mercancía",
  "Booking": "Se reserva el espacio en el barco con la naviera",
  "X salida barco": "Reserva hecha; esperando a que el barco zarpe",
  "Tránsito": "La mercancía va navegando hacia Cuba",
  "Def Importadora": "Hay que definir qué importadora la traerá",
  "Contratación Importadora": "Firmando el contrato con la importadora",
  "Pago Importadora": "Pagando a la importadora",
  "Liberación Importadora": "La importadora liberó los contenedores en el puerto; falta sacarlos de Mariel",
  "Canal Rojo": "Algún contenedor cayó en canal rojo: la aduana revisa la carga",
  "Extracción": "Contenedores sacados de Mariel; falta recibirlos en el almacén",
  "Recibido almacén": "La mercancía llegó al almacén",
  "X Cargar": "Por cargar la mercancía",
  "X Confirmación Recogida": "Esperando confirmar que se recogió",
  "X Confirmación Entrega": "Esperando confirmar la entrega",
  "Parcial": "Se entregó solo una parte",
  "Cargado": "Mercancía cargada y entregada",
  "Pago solicitado": "Se solicitó el pago al proveedor",
  "Pagado": "El pago al proveedor está hecho",
  "Transporte solicitado": "Se pidió el transporte para recoger",
  "Compra recogida": "La mercancía ya se recogió",
  "Factura entregada": "La factura ya se entregó"
};
export const stepHint = (status) => STEP_HINT[status] ?? null;

// ── Historial de cambios: nombre legible de cada campo y de su valor (no se enseñan nombres técnicos) ──
const HISTORY_LABELS = {
  status: "el paso", status_reason: "el motivo", paused_from_status: "el paso antes de posponer",
  ets: "la ETS (salida)", eta: "la ETA (llegada)", importer_id: "la importadora", importer: "la importadora",
  forwarder: "el transportista / naviera", payment_terms: "la condición de pago", payments: "las cuotas",
  paid_amount: "lo pagado", paid_pct: "el % pagado", total_amount: "el importe total", currency: "la moneda",
  legal_signed_date: "la firma de Jurídico", legal_submitted_date: "la presentación a Jurídico",
  received_date: "la fecha de recibido en almacén", destination_warehouse: "el almacén de destino",
  merchandise: "la mercancía", company: "la empresa", comercial: "el comercial", flow_type: "el tipo de operación",
  supplier_id: "el proveedor", quote_id: "la oferta", origin_country: "el país de origen", notes: "las notas",
  economy_docs: "los documentos entregados a Economía", economy_docs_status: "los documentos entregados a Economía",
  container_return_date: "la devolución del vacío", bl_number: "el BL", container_number: "el contenedor",
  importer_payment: "el pago a la importadora", priority: "la prioridad", code: "el código", legacy_code: "el código de la hoja",
};
export function historyFieldLabel(field) {
  if (!field) return "un dato";
  if (HISTORY_LABELS[field]) return HISTORY_LABELS[field];
  // Desconocido: «some_field_name» → «some field name», sin guiones bajos
  return String(field).replace(/_id$/, "").replace(/_/g, " ").trim();
}
/** Valor legible: fechas dd/mm/aaaa, sí/no, ids por nombre si se conocen (`names`: Map id → nombre). */
export function historyValue(v, names) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ][\d:.]+Z?)?$/.exec(s);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  if (s === "true" || s === "false") return s === "true" ? "Sí" : "No";
  return names?.get?.(s) ?? s;
}
