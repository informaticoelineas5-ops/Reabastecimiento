// Lectura de los campos vm* (ventas por mes) de indg_ap_sub, ya convertidos por parseVm() en salesIndicesClient.
// Interpretación (confirmar con BD): vmDiasDisponibleMesAnterior = días del mes anterior en que el producto tuvo existencia.
const MS_DIA = 86400000;
const hoy0 = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };

/** Días desde la última venta (null si no hay fecha). */
export function diasSinVender(vm) {
  if (!vm?.ultimaVenta) return null;
  const [y, m, d] = vm.ultimaVenta.split("-").map(Number);
  if (!y) return null;
  return Math.max(0, Math.round((hoy0() - new Date(y, m - 1, d)) / MS_DIA));
}

/** Texto corto: «hoy», «hace 5 días», «hace 3 meses». */
export function textoUltimaVenta(vm) {
  const d = diasSinVender(vm);
  if (d == null) return "sin ventas registradas";
  if (d === 0) return "hoy";
  if (d === 1) return "ayer";
  if (d < 60) return `hace ${d} días`;
  return `hace ${Math.round(d / 30)} meses`;
}

/** Vendió en pocos meses del último año (esporádico): de 1 a 4. Con 0 meses no es esporádico: no vendió nada. */
export const esEsporadico = (vm) => vm?.mesesConVenta12m != null && vm.mesesConVenta12m >= 1 && vm.mesesConVenta12m <= 4;

/** Texto de ayuda con los datos crudos de ventas por mes (de dónde sale «Últ. venta» y «esporádico»). */
export function detalleVm(vm) {
  if (!vm) return "Sin datos de ventas por mes para este producto.";
  const n = (x) => (x == null ? "—" : x);
  return `Datos del reporte indg_ap_sub (campos vm*): última venta ${n(vm.ultimaVenta)} · meses con venta en 12 meses ${n(vm.mesesConVenta12m)} · ventas 12 meses ${n(vm.ventas12m)} · ventas 3 meses ${n(vm.ventas3m)} · actualizado ${n(vm.actualizado)}`;
}

/**
 * Mes anterior con quiebre: si estuvo agotado varios días, su promedio engaña (vendió poco por falta de stock).
 * Devuelve { diasAgotado, diasMes, promedioReal } o null si no hubo quiebre relevante (< 3 días) o no hay datos.
 * promedioReal = ventas del mes anterior / días con existencia.
 */
export function quiebreMesAnterior(vm) {
  if (!vm || vm.diasDisponibleMesAnterior == null) return null;
  const h = hoy0();
  const diasMes = new Date(h.getFullYear(), h.getMonth(), 0).getDate();   // días del mes anterior
  const diasAgotado = Math.max(0, diasMes - vm.diasDisponibleMesAnterior);
  if (diasAgotado < 3) return null;
  const promedioReal = vm.diasDisponibleMesAnterior > 0 && vm.ventasMesAnterior != null ? vm.ventasMesAnterior / vm.diasDisponibleMesAnterior : null;
  return { diasAgotado: Math.round(diasAgotado), diasMes, promedioReal };
}

/**
 * Tendencia: ritmo diario del mes en curso frente al del mes anterior.
 * Devuelve { dir: "sube"|"baja"|"estable", pct } o null si el mes acaba de empezar (< 5 días) o no hay base.
 */
export function tendencia(vm) {
  if (!vm || vm.ventasMesActual == null || vm.ventasMesAnterior == null) return null;
  const h = hoy0();
  const diaDelMes = h.getDate();
  if (diaDelMes < 5) return null;
  const diasMesAnt = new Date(h.getFullYear(), h.getMonth(), 0).getDate();
  const ant = vm.ventasMesAnterior / diasMesAnt;
  if (!(ant > 0)) return null;
  const act = vm.ventasMesActual / diaDelMes;
  const pct = Math.round((act / ant - 1) * 100);
  return { dir: pct >= 20 ? "sube" : pct <= -20 ? "baja" : "estable", pct };
}

export const TENDENCIA_ICONO = { sube: "▲", baja: "▼", estable: "▬" };
export const TENDENCIA_CLASE = { sube: "text-success", baja: "text-destructive", estable: "text-muted-foreground" };
