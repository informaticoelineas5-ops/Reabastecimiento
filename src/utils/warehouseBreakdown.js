// Cálculos del desglose de existencia y ventas por almacén (ver fetchIndgBreakdownByCodes).
import { computeIndiceAvg } from "@/api/salesIndicesClient";

const suma = (arr, k) => arr.reduce((s, r) => s + (Number(r[k]) || 0), 0);

/**
 * rows: filas por almacén de UN producto. mineKeys: claves de los almacenes del usuario (más el de la fila, si se quiere).
 * selectedKeys: índices de venta elegidos por el usuario (el promedio diario se calcula con ellos, como en la Propuesta).
 * Devuelve las filas de «mis almacenes», las del resto (de más a menos existencia) y los totales. La existencia global suma TODOS los almacenes.
 */
export function summarizeBreakdown(rows, mineKeys = [], selectedKeys = []) {
  const mine = new Set((mineKeys ?? []).map(String));
  const all = (rows ?? []).map(r => {
    const iavg = r.indices ? computeIndiceAvg(r.indices, selectedKeys) : null;
    const cobertura = iavg > 0 && r.existencia != null ? r.existencia / iavg : null;
    return { ...r, iavg, cobertura, mine: mine.has(String(r.almacenKey)) };
  });
  const mineRows = all.filter(r => r.mine);
  const others = all.filter(r => !r.mine).sort((a, b) => (b.existencia ?? 0) - (a.existencia ?? 0));
  return {
    all, mineRows, others,
    totalMine: suma(mineRows, "existencia"), totalOthers: suma(others, "existencia"), global: suma(all, "existencia"),
    reservaGlobal: suma(all, "reserva"), iavgGlobal: suma(all.map(r => ({ v: r.iavg ?? 0 })), "v"),
    ventas12mGlobal: suma(all.map(r => ({ v: r.vm?.ventas12m ?? 0 })), "v"),
    // ¿Lo que hay en otros almacenes cubre lo que se quiere pedir?
    cubre: (qty) => qty > 0 && suma(others, "existencia") >= qty,
  };
}

export const fmtN = (n, d = 0) => (n == null ? "—" : Number(n).toLocaleString("es", { maximumFractionDigits: d }));
