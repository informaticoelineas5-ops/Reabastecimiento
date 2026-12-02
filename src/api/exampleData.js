// Datos de EJEMPLO para Importadoras y Créditos a favor mientras el servidor no tenga datos (hasta que se migre el histórico).
// Nunca se mezclan con los reales: las pantallas los muestran solo si el servidor responde vacío, con un aviso, y desaparecen
// en cuanto haya un dato real. Los ids empiezan por "ej-" para que ninguna acción los envíe al servidor.
const DAY = 86400000;
const iso = (daysAgo) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);

export const isExampleId = (id) => String(id ?? "").startsWith("ej-") || String(id ?? "").startsWith("demo-");

const IMP = [
  ["Norte", "Atiende carga seca y congelada. Contrato vigente.", 14, 4, 17],
  ["Sur", "Buen tiempo de levante en Mariel.", 11, 9, 21],
  ["Este", "Pide los documentos con 5 días de antelación.", 9, 15, 19],
  ["Oeste", "Solo carga seca.", 7, 28, 24],
  ["Central", "Trabaja con mipymes autorizadas.", 6, 12, 16],
  ["Mariel", "Tramita equipos con homologación (ONURE).", 5, 20, 26],
  ["Habana", "Contrato en renovación.", 4, 35, 23],
  ["Occidente", "Operaciones de congelados.", 4, 7, 15],
  ["Oriente", "Recién incorporada.", 2, 50, 29],
  ["Costa", "Sin operaciones este año.", 0, null, null],
  ["Puerto", "Demora habitual en la liberación.", 8, 6, 31],
  ["Atlántico", "Inactiva por decisión de dirección.", 1, 210, 22, false],
];
export const EXAMPLE_IMPORTERS = IMP.map(([n, notes, ops, last, avg, active], i) => ({
  id: `ej-imp-${i + 1}`, name: `Importadora Ejemplo ${n}`, notes, is_active: active !== false, example: true,
  address: `Calle ${10 + i * 3} No. ${100 + i * 17} e/ ${i + 2} y ${i + 5}, La Habana`,
  contacts: [0, 1, 2].slice(0, i % 3 + 1).map(k => ({ name: `Contacto ${k + 1} de ${n}`, position: ["Director", "Especialista comercial", "Logística"][k], phone: `+53 5${i}${k}0 ${1000 + i * 37 + k}` })),
  contract_e: i % 5 !== 4, contract_s: i % 4 === 0,
  stats: { operations: ops, last_operation: last == null ? null : iso(last), avg_days_eta_to_received: avg },
}));

const CR = [
  ["A", "EJ11-2601", "Cotizaciones S0001 y S0002", 16452.5, "USD", "Ofertas no disponibles", "Liquidado", "Cotizaciones S0101; S0102"],
  ["B", "EJ12-2602", "Conciliación may/26", 13515.06, "CUP", "Diferencia de precio facturado", "Liquidado", "Conciliación jun/26"],
  ["C", "EJ13-2603", "Nota de crédito NC-0041", 2840, "EUR", "Mercancía dañada en recepción", "Pendiente", null],
  ["D", null, "Factura F-7782", 950, "USD", "Pago de más en la primera cuota", "Pendiente", null],
  ["E", "EJ15-2605", "Acta de merma 0007", 4210.75, "USD", "Merma en contenedor refrigerado", "Pendiente", null],
  ["F", "EJ16-2606", "Cotización S0220", 18000, "CUP", "Anticipo no aplicado", "Pendiente", null],
  ["G", "EJ17-2607", "Nota de crédito NC-0052", 1275.4, "EUR", "Descuento por volumen", "Liquidado", "Factura F-8120"],
  ["H", "EJ18-2608", "Conciliación abr/26", 6320, "MLC", "Diferencia de cambio", "Pendiente", null],
  ["I", null, "Oferta cancelada OC-33", 3000, "USD", "Reembolso de anticipo", "Pendiente", null],
  ["J", "EJ20-2610", "Acta de merma 0011", 860.9, "USD", "Faltante en recepción", "Liquidado", "Nota de crédito NC-0060"],
  ["K", "EJ21-2611", "Factura F-9033", 22500, "CUP", "Pago duplicado", "Pendiente", null],
  ["L", "EJ22-2612", "Nota de crédito NC-0067", 5100, "EUR", "Producto no conforme", "Pendiente", null],
  ["M", "EJ23-2613", "Conciliación jul/26", 1890, "USD", "Ajuste de precio", "Liquidado", "Factura F-9411"],
  ["N", "EJ24-2614", "Cotización S0301", 7400, "USD", "Ofertas no disponibles", "Pendiente", null],
];
export const EXAMPLE_CREDITS = CR.map(([s, op, doc, amount, currency, concept, status, settled], i) => ({
  id: `ej-cr-${i + 1}`, supplier_id: null, supplier_name: `Proveedor ejemplo ${s}`, operation_code: op, reference_doc: doc,
  amount, currency, concept, status, settled_by_doc: settled, created_at: new Date(Date.now() - (20 + i * 9) * DAY).toISOString(), example: true,
}));
