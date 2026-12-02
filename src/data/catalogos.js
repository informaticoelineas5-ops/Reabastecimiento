import { OPERATION_STEPS, OP_EXITS, ALL_OPERATION_STATUSES } from "@/utils/operationFlow";

// Catálogos compartidos del proceso de compras. Salen de la hoja «V.Datos» del libro «CC Comerciales Compra» de los
// comerciales (su fuente de verdad hoy). PROVISIONAL: cuando el backend sirva /catalogs, esta lista se reemplaza por esa
// respuesta y este archivo queda solo como respaldo.

export const TIPOS_PROVEEDOR = ["Emp Extranjera", "Emp Mixta", "Emp Nacional", "Mipyme", "TCP", "Cooperativa"];

export const TIPOS_COMERCIALIZACION = [
  "DAP", "Importación", "Merc Nacionalizada", "Consignación",
  "Producción Nac", "Venta Online", "Venta Plaza", "Leasing con opc compra",
];

// Estado de una OFERTA del proveedor (columna ESTADO de la hoja BD OP). Desde el rediseño de nov‑2026 pertenece a la Oferta
// (/supplier-quotes), no al catálogo (/supplier-offers). `tone` usa colores de estado del sistema de diseño.
export const ESTADOS_OFERTA = [
  { value: "EN PROCESO",                    label: "En proceso",                  tone: "info" },
  { value: "PENDIENTE PROPUESTA COMERCIAL", label: "Pendiente propuesta comercial", tone: "warning" },
  { value: "PENDIENTE IC",                  label: "Pendiente IC",                tone: "warning" },
  { value: "PENDIENTE M/E",                 label: "Pendiente M/E",               tone: "warning" },
  { value: "CONCURRENCIA",                  label: "Concurrencia",                tone: "info" },
  { value: "APROBADO",                      label: "Aprobado",                    tone: "success" },
  { value: "RECHAZADO IC",                  label: "Rechazado IC",                tone: "destructive" },
  { value: "RECHAZADO M/E",                 label: "Rechazado M/E",               tone: "destructive" },
  { value: "DESESTIMADO",                   label: "Desestimado",                 tone: "neutral" },
  { value: "NO PRIORIDAD",                  label: "No prioridad",                tone: "neutral" },
];

export const PRIORIDADES_OFERTA = [1, 2, 3, 4, 5];   // 1 = la más urgente

// Categoría del proveedor (A–D). Hoy la asigna el comercial a mano según su volumen de operaciones; el backend la calculará.
export const CATEGORIAS_PROVEEDOR = [
  { value: "A", hint: "Más operaciones" },
  { value: "B", hint: "Operaciones frecuentes" },
  { value: "C", hint: "Pocas operaciones" },
  { value: "D", hint: "Sin o casi sin operaciones" },
];

// Cada cuánto se contacta al proveedor; `dias` fija el próximo contacto al marcar «contactado» (null = no se programa).
export const FRECUENCIAS_CONTACTO = [
  { value: "Semanal",       dias: 7 },
  { value: "Frecuente",     dias: 15 },
  { value: "Mensual",       dias: 30 },
  { value: "Bimensual",     dias: 60 },
  { value: "Trimestral",    dias: 90 },
  { value: "Descontinuado", dias: null },
];
export const diasDeFrecuencia = (f) => FRECUENCIAS_CONTACTO.find(x => x.value === f)?.dias ?? null;

export const FORMAS_PAGO = ["Efectivo", "Transferencia", "Tarjeta Clásica Personal", "Tarjeta Clásica Empresarial", "Cuenta USD emp", "Tarjeta Tropical", "Transferencia exterior"];
export const MONEDAS = ["CUP", "MLC", "USD", "EUR"];

const TONES = {
  success:     "bg-success/10 text-success border-success/30",
  warning:     "bg-warning/15 text-warning border-warning/30",
  destructive: "bg-destructive/10 text-destructive border-destructive/30",
  info:        "bg-info/10 text-info border-info/30",
  neutral:     "bg-muted text-muted-foreground border-border",
};
export const toneClass = (tone) => TONES[tone] ?? TONES.neutral;
export const estadoOferta = (v) => ESTADOS_OFERTA.find(e => e.value === v) ?? null;

// ── Operaciones de compra (hoja «BD 26 M.I» y hermanas). Mismos valores que «Estado Operaciones» de V.Datos. ──
export const TIPOS_FLUJO = [
  { value: "importacion", label: "Importación / DAP" },
  { value: "plaza",       label: "Compra en plaza" },
  { value: "mipyme_tcp",  label: "Mipyme / TCP" },
  { value: "nacional",    label: "Empresa nacional" },
];
export const flujoLabel = (v) => TIPOS_FLUJO.find(f => f.value === v)?.label ?? v ?? "—";

// Pasos de una operación: viven en utils/operationFlow.js (por tipo de operación). Aquí se reexportan con los nombres de
// siempre para no romper a quien los use. «Oferta en Proceso» y «Negociación proveedor» ya no son de la operación.
export const ESTADOS_OPERACION = OPERATION_STEPS.importacion;
export const ESTADOS_OPERACION_PLAZA = OPERATION_STEPS.plaza.map(s => s.value);
export const ESTADOS_OPERACION_SALIDA = OP_EXITS;
export const TODOS_ESTADOS_OPERACION = ALL_OPERATION_STATUSES;

export const EMPRESAS = ["ELINEAS", "SUMI", "TETE"];
export const ALMACENES_DESTINO = ["Thaba", "Latino", "Hacendado"];
export const TIPOS_CARGA = [{ value: "seco", label: "Seco" }, { value: "congelado", label: "Congelado" }];

// Semáforo de Mariel: lo calcula el servidor (`port_alert`); aquí solo cómo se ve cada valor.
export const PORT_ALERTS = {
  ok:                 { label: "En plazo",            tone: "success" },
  warning:            { label: "Por vencer",          tone: "warning" },
  overdue_extraction: { label: "Extracción vencida",  tone: "destructive" },
  overdue_return:     { label: "Devolución vencida",  tone: "destructive" },
};

// Documentos que se revisan por operación (checklist). Los tres primeros salen del punto 3 del pedido al backend; ONURE y
// ozono son nuevos (ver CONTRATO_FRONT_OPERACIONES.md). Cada uno es "pendiente" | "ok" | "no_aplica".
export const DOCUMENTOS_OPERACION = [
  { key: "docs_delivered_economia", label: "Documentos entregados a Economía" },
  // INHEM, veterinaria, fitosanitario y ONURE son de cada contenedor (utils/containerFlow.js · RELEASES)
  // «Ozono» ya no es un trámite de la operación: es una licencia de la importadora por producto (rediseño nov‑2026)
];
export const ESTADOS_DOCUMENTO = [
  { value: "pendiente", label: "Pendiente", tone: "warning" },
  { value: "ok",        label: "Listo",     tone: "success" },
  { value: "no_aplica", label: "No aplica", tone: "neutral" },
];

export const CONDICIONES_PAGO = [
  "15% confirmación / 85% 10 días antes de la llegada a puerto",
  "20% confirmación / 80% al BL",
  "20% confirmación / 80% antes de la llegada a puerto",
  "20% confirmación / 80% previo al embarque",
  "25% confirmación / 50% al embarque / 25% a la recepción",
  "25% confirmación / 50% al embarque / 25% 30 días después de la recepción",
  "25% confirmación / 35% al BL / 40% a la recepción",
  "25% confirmación / 75% 10 días antes de llegar a Miami",
  "30% confirmación / 70% en Kingston",
  "30% confirmación / 70% arribo a Mariel",
  "30% confirmación / 70% al BL",
  "30% confirmación / 30% al BL / 40% arribo a Mariel",
  "30% confirmación / 70% 10 días antes de arribo a Mariel",
  "35% confirmación / 65% embarque",
  "40% confirmación / 60% arribo a Mariel",
  "40% confirmación / 60% al BL",
  "50% confirmación / 50% arribo a Mariel",
  "50% confirmación / 50% al BL",
  "50% confirmación / 50% embarque",
  "50% confirmación / 50% recepción almacén",
  "50% confirmación / 50% a 90 días del BL",
  "50% confirmación / 25% al BL / 25% arribo a Mariel",
  "60% confirmación / 40% al BL",
  "80% confirmación / 20% arribo a Mariel",
  "100% confirmación", "100% arribo a Mariel", "100% al embarque",
  "Anticipado", "Anticipado y por cuotas", "A la carga",
  "5 días posterior fact", "30 días posterior fact", "Se desconoce",
];
export const ESTADOS_PAGO = [
  { value: "pendiente", label: "Pendiente", tone: "warning" },
  { value: "pagado",    label: "Pagado",    tone: "success" },
];

// ── Listas de la hoja «V.Datos» de los comerciales que ahora se gestionan en «Validación de Datos» ──
// Son los valores de partida: mientras el servidor no publique /nomenclators (o si falla) se usan estos.
export const PRODUCTOS_GLOBAL = [
  "Alimentos", "Bebidas", "Confecciones textiles", "Calzado", "Electrónica",
  "Ferretería", "Mobilliario", "Materiales de Construcción", "Herramientas",
  "Aseo", "Cosmética", "Perfumería", "Juguetes", "Materiales de Oficina",
  "Electrodomésticos", "Transporte-Izaje", "Artículos para Mascotas",
  "Clima y Refrigeración", "Medicamentos", "Menaje hogar", "Ofimática",
  "Energías Alternativas", "Maquinarias", "Iluminación",
  "Partes y Piezas Transporte", "Seguridad", "Sublimación", "Fotografía y Video",
  "Jardinería", "Cigarros", "Aceites y Lubricantes", "Servicios",
  "Artículos para Fiestas", "Piscinas", "Equipamiento cocina",
  "Control de Plagas", "Productos industriales y de servicios", "Insumos",
  "Implementos Deportivos", "Decoración", "Operador logístico", "Almacenamiento",
  "Combustible", "Vehículos",
];

export const PRODUCTOS_ESPECIFICOS = [
  "Accesorios Higiene Personal", "Aceite de cocina", "Aceite de Oliva",
  "Aceites y lubricantes", "Aguas embotelladas", "Ajuar de cama",
  "Alimentos procesados", "Almohadas", "Arroz", "Artículos de Decoración",
  "Artículos de ferretería", "Artículos de limpieza", "Artículos de Verano",
  "Artículos litografiados", "Artículos para el hogar", "Aseo del Cabello",
  "Aseo del Hogar", "Barniz", "Batería de cocina", "Baterías", "Baterías de litio",
  "Batidoras", "Bebidas alcohólicas", "Bebidas energéticas", "Bicicletas",
  "Bocinas", "Cableado y Conductores", "Café", "Café Bustelo", "Café e Infusiones",
  "Café la Carreta", "Café La Llave", "Café marcas nacionales", "Calentadores de gas",
  "Calentadores eléctricos", "Cámaras", "Cámaras de Seguridad", "Cámaras Frías",
  "Camión refrigerado", "Capas de agua", "Cargadores de baterías de litio",
  "Cárnicos", "Carros", "Celulares", "Cementos", "Cerveza Bucanero", "Cerveza Cristal",
  "Cerveza Heineken", "Cerveza Parranda", "Cervezas Importadas", "Cervezas Nacionales",
  "Chococolate en Polvo", "Chocolate", "Chorizo", "Cigarros", "Cintas adhesivas",
  "Coca-Cola", "Cocinas", "Colchones", "Condimentos naturales deshidratados",
  "Confituras", "Control y Automatización", "Cortes de Cerdo", "Cortes de Res",
  "Cortinas", "Cosméticos", "Cristalería", "Culeros desechables", "Derivados chocolates",
  "Detergente", "Edredones", "Encurtidos", "Enlatados", "Equipos de audio",
  "Equipos para envasar", "Equipos para etiquetar", "Escobas",
  "Estabilizadores de voltaje", "Estanterías", "Extintores", "Fabricante de tornillos",
  "Fanta", "Freezer", "Fundas", "Galletas", "Gelatinas", "Granos", "Helados",
  "Herramientas", "Hojas", "Hypermalt", "Impermeabilizantes", "Implementos deportivos",
  "Impresoras", "Insumos de almacén", "Insumos desechables", "Jabones", "Jamón",
  "Jarras", "Jugos", "Jugos Importados", "Jugos Juver", "Jugos La Estancia",
  "Jugos nacionales", "Juguetes", "Lácteos", "Lámparas", "Leche condensada",
  "Leche en Polvo", "Leche evaporada", "Leche Fluída", "Legumbres", "Lencerías varias",
  "Licores", "Lonas", "Luminarias", "Madera", "Malta Bucanero", "Malta Morena",
  "Maltas", "Mantequilla", "Mariscos", "Material de oficina", "Mayonesa",
  "Medicinas", "Medios de Protección", "Menaje de cocina", "Mesas",
  "Mesas y sillas de dominó", "Metales", "Microwaves", "Mochilas", "Montacargas",
  "Morteros", "Moto eléctrica", "Muebles sanitarios", "Natillas", "Neumáticos",
  "Paneles solares", "Papel oficina", "Papel sanitario", "Pastas alimenticias",
  "Pellys", "Perfumes", "Pescados", "Pinturas", "Pladur", "Plantas eléctricas",
  "Plomería", "Pollo", "Porcelanato", "Productos Badia", "Productos Carnation",
  "Productos Colgate", "Productos D´Gary", "Productos Don Simón", "Productos Goya",
  "Productos Guillette", "Productos Gullón", "Productos La Costeña",
  "Productos La Lechera", "Productos Milexus", "Productos Nestlé", "Productos Palmolive",
  "Productos para el cuidado personal", "Protección Eléctrica", "Protectores de línea",
  "Queso Crema", "Queso Gouda", "Quesos", "Rastras", "Real Malt", "Refresco",
  "Refresco instantáneo", "Refrescos importados", "Refrescos nacionales", "Refrescos Santa",
  "Ropa reciclada", "Sábanas", "Sal", "Salchichas", "Salsa/pasta de tomate", "Salsas",
  "Sazones", "Servicio de impresiones", "Servicio de sublimación",
  "Servicios de llenado de extintores", "Sillas", "Snacks secos", "Soldaduras",
  "Sombrillas", "Splits", "Sprite", "Televisores", "Termos", "Toallitas Húmedas",
  "Toldos", "Tóner", "Traspaletas", "Triciclo", "Útiles del hogar", "Vajilla",
  "Vainilla", "Velas", "Ventiladores", "Vinagre", "Vinos", "Yogurt", "Zapatos",
  "Abrasivos", "Azúcar", "Cereales", "Conservas", "Contenedores", "Diesel",
  "Embutidos", "Etiquetas", "Film Alimentario", "Gasolina", "Harinas", "Insumos",
  "ISOTanques", "Nylon retráctil", "Quimicos para piscinas",
  "Autos eléctricos", "Autos mecánicos",
];

export const CARGOS_CONTACTO = [
  "Comercial", "Jefe Comercial", "Facturador", "Cartera Clientes", "Jurídico", "CEO", "Gerente Export Import",
  "Gerente Cuentas", "Representante", "Gerente Ventas", "Socio", "Dueño", "Director Importaciones", "Comprador",
  "Apoderado", "Jefe Facturación", "Gerente", "Logístico",
];

export const TRANSPORTISTAS = [
  "BUENFIL", "DIVEP", "IBERATRANS", "TRANSPORTACIONES APARICIO", "TRANSPORTES CONDOR", "EG TRANSPORTE SURL",
  "MECANITEC SURL", "TRANSEAT", "PROVEEDOR", "COMPLEJO CASA SANDRA SRL", "VIRGILIO TCP", "TCP NOEL PÉREZ RDGUEZ",
  "FAIRLAINER", "El ALMIRANTE", "ELINEAS", "CSS SIMON PÉREZ",
];
