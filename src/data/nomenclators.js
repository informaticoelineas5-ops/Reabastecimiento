// Listas que se gestionan en «Validación de Datos» (en el servidor: /nomenclators). Son las de la hoja «V.Datos» de los
// comerciales que no mueven lógica del sistema. Países, estados, pasos, tipos de operación y tipo de carga siguen fijos.
// El valor guardado en cada registro es el texto (`value`): por eso no se puede renombrar ni borrar, solo añadir,
// ordenar y desactivar. Contrato: BACKEND_4_VALIDACION_DATOS.md.
import {
  TIPOS_PROVEEDOR, TIPOS_COMERCIALIZACION, PRODUCTOS_GLOBAL, PRODUCTOS_ESPECIFICOS, CARGOS_CONTACTO, FORMAS_PAGO,
  MONEDAS, CONDICIONES_PAGO, ALMACENES_DESTINO, EMPRESAS, FRECUENCIAS_CONTACTO, TRANSPORTISTAS,
} from "./catalogos";
import { defaultFlowType } from "@/utils/quoteFlow";

const FLOW = (t) => defaultFlowType({ supplier_type: t });

// extra.kind: "days" → `extra.days` (frecuencia); "flow_type" → `extra.flow_type` (tipo de operación por defecto)
export const NOMENCLATOR_LISTS = [
  { key: "tipo_proveedor", label: "Tipo de proveedor", group: "Proveedores", usedIn: "Ficha del proveedor",
    extra: "flow_type", help: "Cada tipo dice qué tipo de operación se propone al registrar su oferta.",
    defaults: TIPOS_PROVEEDOR.map(v => ({ value: v, extra: { flow_type: FLOW(v) } })) },
  { key: "tipo_comercializacion", label: "Tipo de comercialización", group: "Proveedores", usedIn: "Ficha del proveedor (puede llevar varios)",
    defaults: TIPOS_COMERCIALIZACION.map(v => ({ value: v })) },
  { key: "productos_global", label: "Productos global", group: "Proveedores", usedIn: "Ficha y filtro de proveedores",
    defaults: PRODUCTOS_GLOBAL.map(v => ({ value: v })) },
  { key: "productos_especificos", label: "Productos específicos", group: "Proveedores", usedIn: "Ficha del proveedor",
    defaults: PRODUCTOS_ESPECIFICOS.map(v => ({ value: v })) },
  { key: "cargo", label: "Cargo del contacto", group: "Proveedores", usedIn: "Contactos del proveedor",
    defaults: CARGOS_CONTACTO.map(v => ({ value: v })) },
  { key: "frecuencia_contacto", label: "Frecuencia de contacto", group: "Proveedores", usedIn: "Ficha del proveedor y agenda",
    extra: "days", help: "Los días deciden cuándo se programa el próximo contacto. Sin días = no se programa.",
    defaults: FRECUENCIAS_CONTACTO.map(f => ({ value: f.value, extra: { days: f.dias } })) },
  { key: "empresa", label: "Empresa", group: "Compras", usedIn: "Ofertas y operaciones",
    defaults: EMPRESAS.map(v => ({ value: v })) },
  { key: "moneda", label: "Moneda", group: "Compras", usedIn: "Ofertas, operaciones, pagos, créditos y proveedores",
    defaults: MONEDAS.map(v => ({ value: v })) },
  { key: "condicion_pago", label: "Condición de pago", group: "Compras", usedIn: "Ofertas y operaciones (incluye las de DAP)",
    defaults: CONDICIONES_PAGO.map(v => ({ value: v })) },
  { key: "forma_pago", label: "Forma de pago", group: "Compras", usedIn: "Pagos de la operación",
    defaults: FORMAS_PAGO.map(v => ({ value: v })) },
  { key: "almacen", label: "Almacén de destino", group: "Operaciones", usedIn: "Operaciones y contenedores",
    defaults: ALMACENES_DESTINO.map(v => ({ value: v })) },
  { key: "transportista", label: "Transportista", group: "Operaciones", usedIn: "Operación (campo Transportista / naviera, como sugerencia)",
    defaults: TRANSPORTISTAS.map(v => ({ value: v })) },
];

export const nomenclatorList = (key) => NOMENCLATOR_LISTS.find(l => l.key === key);

/** Filas por defecto (las del código), con el mismo formato que devuelve el servidor. */
export function defaultNomenclatorRows() {
  return NOMENCLATOR_LISTS.flatMap(l => l.defaults.map((d, i) => ({
    id: `def-${l.key}-${i}`, list_key: l.key, value: d.value, sort_order: (i + 1) * 10, is_active: true, extra: d.extra ?? null,
  })));
}
