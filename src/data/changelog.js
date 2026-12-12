// Notas de cada versión publicada. La versión del sistema vive en package.json (ver src/lib/version.js);
// al publicar una nueva, su entrada va la primera aquí con el mismo número.
export const CHANGELOG = [
  {
    version: "3.0.23",
    date: "Diciembre 2026",
    title: "Nuevo flujo de Pedido y Oferta (modo de prueba)",
    changes: [
      { type: "new",     text: "Nuevo flujo del pedido: Borrador → Revisión IC → Revisión M/E → Aprobado → Enviado al proveedor. Mientras el servidor no lo tenga, un admin puede probarlo en su navegador desde el detalle del pedido" },
      { type: "new",     text: "Tabla de revisión con la cantidad del Sistema, del Comercial, de IC y de M/E, cada una con su nota; M/E tiene la última palabra y al aprobar esa cantidad queda guardada en el pedido" },
      { type: "new",     text: "IC o M/E pueden rechazar el pedido con motivo: vuelve al comercial en Borrador y ve el motivo. Con el pedido aprobado el comercial ya no cambia cantidades, solo lo envía al proveedor o lo cancela" },
      { type: "new",     text: "La campana avisa a IC y a M/E de los pedidos que tienen que revisar, y al comercial de los rechazados y de los aprobados listos para enviar" },
      { type: "new",     text: "Oferta de un pedido: IC revisa los precios y la aprueba directamente; solo pasa por M/E si trae productos nuevos. La oferta directa sigue pasando por IC y M/E" },
      { type: "new",     text: "Productos nuevos en la oferta: salen marcados «Nuevo (no pedido)», se indica la «Cantidad que quiero» y se pide la ampliación al proveedor con un Excel; la oferta queda «Esperando respuesta del proveedor»" },
      { type: "new",     text: "La respuesta del proveedor se registra como versión 2 de la oferta; la versión 1 se guarda tal cual para consulta y cada una enlaza con la otra" },
      { type: "new",     text: "Nota en cada decisión (enviar, aprobar, rechazar) del pedido y de la oferta: queda en el historial y la última se ve arriba para quien sigue" },
    ],
  },
  {
    version: "3.0.22",
    date: "Diciembre 2026",
    title: "Pedido en Excel, quitar líneas en bloque y aviso de precio",
    changes: [
      { type: "new",     text: "El pedido se descarga también en Excel, con las mismas líneas y bloques que el PDF para el proveedor" },
      { type: "new",     text: "Al cargar una Oferta se pueden marcar varias líneas y quitarlas de una vez (con «Marcar todas»), en vez de una por una" },
      { type: "new",     text: "«Pedido contra oferta» resalta los productos cuyo precio cambia más del umbral (5 % por defecto) y permite filtrarlos, para que IC decida si el cambio es lógico" },
      { type: "improve", text: "Al guardar un proveedor con frecuencia de contacto y sin fecha, el próximo contacto se programa solo (hoy + días de la frecuencia) y aparece en Agenda y avisos" },
      { type: "improve", text: "La Oferta explica la regla de carga: debe quedar igual al documento del proveedor; se corrige o se reemplaza el archivo mientras está «En proceso» y se bloquea al enviarla a IC" },
    ],
  },
  {
    version: "3.0.21",
    date: "Diciembre 2026",
    title: "Registrar catálogo vuelve a funcionar",
    changes: [
      { type: "fix", text: "«Registrar catálogo» fallaba con «Unrecognized key: default_currency»: ya no se envía la moneda al crearlo. La moneda de los precios sale del archivo al importarlo (columna «Moneda» o encabezado del precio) y se puede elegir en el importador" },
    ],
  },
  {
    version: "3.0.20",
    date: "Diciembre 2026",
    title: "ETS y ETA desde los contenedores",
    changes: [
      { type: "improve", text: "En importación, la ETS y la ETA de la operación ya no se escriben a mano: salen de los contenedores (ETD más temprana y ETA más próxima sin recibir) y se editan en cada contenedor" },
      { type: "fix",     text: "Al pasar a «Tránsito» sin fechas, explica que falta la ETD (salida) en al menos un contenedor y lleva a «Contenedores», en vez de «un dato que pide el servidor»" },
      { type: "improve", text: "Al crear o editar una Oferta ya no se pide «enlace al documento»; el de las ofertas migradas se muestra como «Documento original (de la hoja)»" },
    ],
  },
  {
    version: "3.0.19",
    date: "Diciembre 2026",
    title: "«¿Quién más lo tiene?» busca en cascada",
    changes: [
      { type: "improve", text: "«¿Quién más lo tiene?» busca primero por el nombre y, si no encuentra nada, por Cód. Prod. TKC, código del proveedor e ID Tienda, e indica por cuál lo encontró" },
      { type: "improve", text: "Si lo encuentra por código del proveedor o ID Tienda, avisa de revisar el nombre (otro proveedor puede usar el mismo código para otro producto)" },
    ],
  },
  {
    version: "3.0.18",
    date: "Diciembre 2026",
    title: "Historial legible y botón principal claro",
    changes: [
      { type: "improve", text: "Historial de cambios de la operación: nombres de campo en lenguaje normal («el paso», «el motivo»…), fechas dd/mm/aaaa e importadora por su nombre" },
      { type: "improve", text: "El botón azul es siempre el paso normal (Extracción, Cargado); los pasos opcionales salen al lado como «Si toca: Canal Rojo» o «Si toca: Parcial»" },
    ],
  },
  {
    version: "3.0.17",
    date: "Diciembre 2026",
    title: "Catálogos: resumen de importación, moneda y vigencia",
    changes: [
      { type: "fix",     text: "Al importar un catálogo, el resumen (nuevos, con cambios, sin cambios) ya no desaparece de golpe; al cerrarlo pasa a Productos" },
      { type: "fix",     text: "La moneda de los precios se lee también de una columna «Moneda» del archivo (antes un catálogo en CUP quedaba en USD)" },
      { type: "fix",     text: "Un catálogo nuevo toma la moneda del proveedor" },
      { type: "improve", text: "«Precios válidos hasta» viene propuesta a 30 días" },
      { type: "new",     text: "Al registrar un catálogo, avisa si el proveedor ya tiene uno válido y ofrece abrirlo para actualizarlo en vez de crear otro" },
    ],
  },
  {
    version: "3.0.16",
    date: "Diciembre 2026",
    title: "Créditos a favor desde la operación",
    changes: [
      { type: "new",     text: "Al desestimar una operación con pagos hechos, se propone crear un crédito a favor por lo pagado, con proveedor y operación ya puestos" },
      { type: "new",     text: "Las incidencias de Cantidad y Calidad tienen el botón «Crédito a favor» para registrar lo que el proveedor nos debe" },
      { type: "improve", text: "Créditos a favor: se muestra cuántos créditos hay en la vista según el filtro" },
    ],
  },
  {
    version: "3.0.15",
    date: "Diciembre 2026",
    title: "Contenedores con más datos y operaciones terminadas",
    changes: [
      { type: "improve", text: "Contenedores: la tabla se desplaza a los lados para ver ETD, liberado, extraído, recibido, vacío devuelto, almacén y notas; el número de contenedor y los botones quedan fijos" },
      { type: "improve", text: "Una operación terminada ya no ofrece «Posponer» ni «Desestimar»" },
      { type: "improve", text: "Documentos: se explica qué es «Documentos entregados a Economía»" },
      { type: "improve", text: "Proveedores: el campo «Comercial (interno)» sugiere los comerciales ya registrados" },
      { type: "improve", text: "Manual de usuario actualizado al flujo actual" },
    ],
  },
  {
    version: "3.0.14",
    date: "Diciembre 2026",
    title: "Operaciones: qué sigue cuando avanza sola",
    changes: [
      { type: "improve", text: "En los pasos de puerto se indica el siguiente paso, qué fecha lo hace avanzar y qué contenedores faltan, con un enlace a los contenedores" },
      { type: "improve", text: "«Posponer» y «Desestimar» explican al pasar el ratón para qué sirve cada uno" },
      { type: "fix",     text: "Explicaciones de Liberación, Canal Rojo y Extracción corregidas" },
    ],
  },
  {
    version: "3.0.13",
    date: "Diciembre 2026",
    title: "Operaciones: pasos explicados, Jurídico y montos con coma",
    changes: [
      { type: "improve", text: "Cada paso de la operación muestra una explicación corta (por ejemplo «X salida barco · esperando a que el barco zarpe»)" },
      { type: "new",     text: "Importación: fechas «Contrato presentado a Jurídico» y «Contrato firmado por Jurídico» en Seguimiento logístico (la firma hace falta para pasar a Pago Importadora)" },
      { type: "fix",     text: "Cuotas: el monto acepta coma o punto y avisa si no se entiende o pasa de lo pendiente, antes de guardar" },
      { type: "fix",     text: "Importación: la ETA de la operación queda bloqueada (sale de los contenedores) y ya no da error al guardar" },
      { type: "improve", text: "Incidencias: el campo «Qué pasó» muestra un ejemplo según el tipo elegido" },
    ],
  },
  {
    version: "3.0.12",
    date: "Diciembre 2026",
    title: "Operaciones: avisos claros y pagos más fáciles",
    changes: [
      { type: "improve", text: "Al avanzar una operación con datos pendientes se explica qué falta y dónde rellenarlo, con un botón «Ir ahí», en lugar de un error rojo" },
      { type: "improve", text: "Al registrar una cuota se proponen los montos según la condición de pago (por ejemplo 20 % y 80 % del total)" },
      { type: "fix",     text: "La condición de pago se guarda al elegirla, sin tener que pulsar «Guardar» en Seguimiento logístico" },
    ],
  },
  {
    version: "3.0.11",
    date: "Diciembre 2026",
    title: "Oferta: los datos para aprobar se completan antes de IC",
    changes: [
      { type: "fix", text: "«Enviar a IC» comprueba antes que estén tipo de operación, empresa, mercancía y moneda, y te lleva a «Datos» si falta alguno" },
      { type: "improve", text: "IC y M/E ven quién debe completar un dato que falta y por qué no pueden editarlo" },
    ],
  },
  {
    version: "3.0.10",
    date: "Diciembre 2026",
    title: "Oferta: aprobar en IC y M/E vuelve a funcionar",
    changes: [
      { type: "fix", text: "Aprobar en IC, aprobar en M/E y reactivar una oferta ya no fallan pidiendo un motivo: se envía uno automático que queda en el Historial" },
    ],
  },
  {
    version: "3.0.9",
    date: "Diciembre 2026",
    title: "Oferta: «Enviar a IC» vuelve a funcionar",
    changes: [
      { type: "fix", text: "«Enviar a IC» ya no falla pidiendo un motivo: se envía uno automático que queda en el Historial (por ejemplo, «El proveedor aceptó el pedido tal cual»)" },
    ],
  },
  {
    version: "3.0.8",
    date: "Diciembre 2026",
    title: "Oferta: registrar la respuesta del proveedor paso a paso",
    changes: [
      { type: "improve", text: "La pestaña Líneas pregunta primero cómo respondió el proveedor: con un archivo, por mensaje o llamada, o aceptando el pedido tal cual" },
      { type: "improve", text: "Al importar el archivo se ve «Pediste / Ofrece» lado a lado, lo que cambia en naranja y lo que no vino en el archivo; ya no aparecen dos listas a la vez" },
      { type: "improve", text: "Al escribir a mano la respuesta, cada casilla indica si es igual al pedido o cuánto pediste" },
      { type: "fix",     text: "«Enviar a IC» se desactiva sin líneas y pide confirmación si las líneas aún son la copia del pedido" },
    ],
  },
  {
    version: "3.0.7",
    date: "Diciembre 2026",
    title: "Oferta: «Esperando oferta» hasta cargar lo del proveedor",
    changes: [
      { type: "improve", text: "Mientras la oferta no tenga lo que ofertó el proveedor, muestra «Esperando oferta» en lugar de cantidades, precios y porcentajes copiados del pedido" },
      { type: "fix",     text: "El pedido muestra el número real de líneas de cada oferta (antes salía «0 líneas · cumple 100 %»)" },
    ],
  },
  {
    version: "3.0.6",
    date: "Diciembre 2026",
    title: "Catálogos y ofertas más claros",
    changes: [
      { type: "new",     text: "Asociación: botón para marcar de una vez como Nuevos todos los productos sin asociar" },
      { type: "improve", text: "«Marcar como Nuevo» se ve al instante, con aviso mientras se guarda" },
      { type: "improve", text: "Fechas con nombres claros: «Precios válidos hasta» en el catálogo y «Oferta válida hasta» en la oferta" },
      { type: "improve", text: "La oferta avisa mientras sus líneas sigan siendo la copia del pedido y no lo que ofertó el proveedor" },
      { type: "improve", text: "La tabla de la propuesta se ajusta a los productos que tiene; las lecturas se reintentan solas si la conexión falla un momento" },
      { type: "fix",     text: "Los nombres con acentos ya no salen rotos (p. ej. «León» en vez de «LeÃ³n»)" },
    ],
  },
  {
    version: "3.0.5",
    date: "Diciembre 2026",
    title: "Listas completas",
    changes: [
      { type: "fix",     text: "Las listas con más de 200 registros (proveedores, ofertas…) ya muestran todos, no solo los 200 primeros" },
    ],
  },
  {
    version: "3.0.4",
    date: "Diciembre 2026",
    title: "Pedidos vinculados a su proveedor",
    changes: [
      { type: "fix",     text: "El pedido generado desde un catálogo guarda su proveedor, así su oferta se registra sin errores" },
    ],
  },
  {
    version: "3.0.3",
    date: "Diciembre 2026",
    title: "Comparador de precios entre proveedores",
    changes: [
      { type: "new",     text: "Buscar un producto en todos los catálogos ordena del más barato al más caro, marca el más barato y muestra cuánto cuesta de más cada uno" },
      { type: "new",     text: "Botón «¿Quién más lo tiene?» en las líneas de la Oferta, del Pedido y de la propuesta del catálogo" },
      { type: "fix",     text: "Registrar oferta: las líneas copiadas del pedido usan la moneda de la oferta" },
      { type: "fix",     text: "Registrar oferta: si el pedido no trae su proveedor, se puede elegir y corregir la elección" },
      { type: "fix",     text: "Catálogos de proveedores: los filtros de vigencia y de estado funcionan como se espera" },
    ],
  },
  {
    version: "3.0.2",
    date: "Diciembre 2026",
    title: "Agenda a pantalla completa",
    changes: [
      { type: "improve", text: "La Agenda usa el mismo ancho que las demás pantallas y muestra más tarjetas por fila" },
    ],
  },
  {
    version: "3.0.1",
    date: "Diciembre 2026",
    title: "Ofertas más directas y correcciones",
    changes: [
      { type: "improve", text: "La oferta del proveedor se envía a IC con un solo botón: «Enviar a IC»" },
      { type: "improve", text: "El pedido ya no pide fechas de pago ni de llegada: se llevan en la operación" },
      { type: "improve", text: "La Agenda muestra los pagos pendientes de las operaciones" },
      { type: "fix",     text: "Registrar la oferta de un pedido sin proveedor vinculado: ahora se elige el proveedor en el formulario" },
    ],
  },
  {
    version: "3.0.0",
    date: "Diciembre 2026",
    title: "Nuevo flujo comercial e identidad visual Elíneas",
    changes: [
      { type: "new",     text: "Ofertas del proveedor con revisión de IC y de M/E; al aprobarse nace la operación" },
      { type: "new",     text: "Operaciones, contenedores e importadoras (con dirección y contactos)" },
      { type: "new",     text: "Pedidos con flujo de estados único, análisis y PDF por secciones" },
      { type: "new",     text: "Botón «Errores y mejoras» en todas las pantallas y módulo Solicitudes con los estados y prioridades del departamento" },
      { type: "new",     text: "Propuesta de Bodegones con datos de indg_ap_sub y U/C calculadas en el servidor" },
      { type: "new",     text: "Rol Auditor: ve y descarga todo, sin poder modificar" },
      { type: "improve", text: "Identidad visual Elíneas: colores, tipografía Roboto y nueva barra lateral plegable" },
      { type: "improve", text: "Panel de producto unificado en Catálogo, Panel de Control y Ranking" },
      { type: "improve", text: "Mensajes de error en español que explican qué pasó y qué hacer" },
      { type: "improve", text: "La versión del sistema se ve en la barra lateral" },
      { type: "improve", text: "Si una pantalla falla ya no queda en blanco: avisa, permite reintentar y registra la incidencia sola" },
    ],
  },
  {
    version: "2.1",
    date: "Junio 2026",
    title: "Flujo de compras completo + mejoras de gestión",
    changes: [
      { type: "new",     text: "Flujo post-confirmación: nuevos estados 'En Tránsito' y 'Pagado' con registro de cantidades reales pagadas por ítem" },
      { type: "new",     text: "Modal de Pago: campo de referencia/factura y detección de discrepancias entre lo pedido y lo pagado" },
      { type: "new",     text: "Pestaña 'Cantidades Pagadas' en el detalle del pedido con tabla comparativa y total pagado" },
      { type: "new",     text: "Stepper visual de progreso del pedido en 7 etapas dentro del detalle" },
      { type: "new",     text: "Módulo Proveedores: campo de contrato, plan de contacto con alertas, historial de pedidos y fecha del último pedido" },
      { type: "new",     text: "Filtro por categoría de producto en el módulo Proveedores" },
      { type: "new",     text: "Sección 'Plan de Contacto' — proveedores a contactar en los próximos 14 días con alertas de urgencia" },
      { type: "new",     text: "Panel de Compras: tabla de estado por proveedor y seguimiento de ofertas en el tiempo con estado de pedido vinculado" },
      { type: "improve", text: "Vista previa de foto del producto al pasar el cursor en Propuesta & Pedido" },
      { type: "improve", text: "Imágenes de producto visibles en el proceso de asociación de IDs" },
      { type: "improve", text: "Estado de asociación en pestaña Ítems ahora muestra el código y nombre del producto vinculado" },
      { type: "improve", text: "Índice de ventas se muestra como número entero si es 1 o más, decimales solo si es menos que 1" },
      { type: "improve", text: "Mini-estadísticas en la cabecera de Ofertas de Proveedores, Pedidos de Compra y Proveedores" },
      { type: "fix",     text: "Nombres de productos ya no se cortan en la tabla de Propuesta & Pedido" },
      { type: "fix",     text: "Login ahora muestra correctamente 'Sistema de Reabastecimiento' como título principal" },
      { type: "fix",     text: "Manual de Usuario corregido: nombre de empresa 'Mercado Elíneas'" },
      { type: "fix",     text: "El rol 'Inventario' ahora puede visualizar los Pedidos de Compra" },
    ],
  },
  {
    version: "2.0",
    date: "Mayo 2026",
    title: "Lanzamiento del sistema de Reabastecimiento",
    changes: [
      { type: "new", text: "Módulo de Catálogo con índices de ventas e índice AVG" },
      { type: "new", text: "Módulo de Ofertas de Proveedores con importación de archivos" },
      { type: "new", text: "Flujo de aprobación IC → Revisor → Comercial" },
      { type: "new", text: "Propuesta de compra automática basada en índices de ventas" },
      { type: "new", text: "Dashboard con KPIs del proceso de reabastecimiento" },
    ],
  },
];

// Versión de las últimas notas: «Novedades» se muestra una vez por cada versión nueva.
export const CURRENT_VERSION = CHANGELOG[0].version;
