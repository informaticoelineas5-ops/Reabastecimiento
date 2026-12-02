# Guía de capacitación: Reabastecimiento (comerciales)

Guía del presentador, solo para **reabastecimiento normal**. Una pasada por cada vista, en orden. Los bloques con ★ son los que más tiempo merecen: el **Panel de Control** y el **flujo de la oferta al pedido**.

**La web responde tres preguntas:**
1. ¿Qué se me está acabando? → Panel de Control, Alertas, Catálogo.
2. ¿Quién me lo vende? → Proveedores y sus ofertas.
3. ¿En qué punto va mi pedido? → Pedidos de Compra, Agenda, campana.

**Orden de la sesión:** 1 Primera entrada · 2 Panel de Control ★ · 3 Ficha del producto · 4 Otras vistas · 5 Proveedores y ofertas · 6 De la oferta al pedido ★ · 7 Agenda y campana · 8 Cierre.
*(Los minutos son una sugerencia: 3 · 15 · 3 · 5 · 10 · 20 · 4 · 3, unos 63 en total.)*

---

## 1. Primera entrada (3 min)

**Idea en una frase:** antes de ver nada, el sistema necesita saber qué almacenes maneja cada uno.

1. Al entrar por primera vez sale la ventana de **bienvenida**.
2. **Almacenes:** buscar por nombre o código y marcar todos los que gestionan.
3. **Índices:** son promedios de venta por día. Dejar los **3 recomendados**.
4. Pulsar **Guardar y empezar**.

> **Decir:** «Sin sus almacenes la web no sabe qué productos mostrarles. Esto se hace una vez y se cambia cuando quieran en Índices de Ventas.»

**Ojo:** si pulsan «Lo haré más tarde», la ventana vuelve a salir al próximo ingreso. Mientras no configuren, el Panel de Control sale vacío.

---

## 2. Panel de Control ★ (15 min)

**Idea en una frase:** es la pantalla de inicio y responde una sola pregunta: ¿qué tengo que reabastecer y cuándo?

### Primero, una palabra: cobertura
Cobertura es **cuántos días de venta le quedan a un producto**: lo que hay en stock dividido entre lo que se vende por día. Todo el panel se ordena por esa cifra.

### 1. Las cinco tarjetas de arriba
Cada tarjeta es una franja de cobertura. Un producto aparece en **una sola**. Al pulsar una, la tabla de abajo muestra solo esos productos.

| Tarjeta | Qué significa |
|---|---|
| Agotados | Sin existencia y con ventas. Urgente hoy. |
| 1 a 7 días | Se agotan esta semana. |
| 8 a 30 días | Reponer este mes. |
| 31 a 45 días | Planificar. |
| 46 a 60 días | En el radar. |

### 2. Las tres tarjetas de situación
- **Sin pedido en curso:** lo que necesita reposición y nadie ha pedido todavía. Es su lista de trabajo.
- **En una propuesta sin avanzar:** pedidos en borrador o revisión con más de 7 días parados.
- **Ya cubiertos por un pedido en curso:** productos que ya vienen en camino. No hay que pedirlos otra vez.

### 3. La tabla «Productos a reabastecer»
| Columna | Qué dice |
|---|---|
| Stock · Venta diaria | Cuánto hay y cuánto se vende por día. |
| Cobertura · Prioridad | Días que le quedan y en qué franja cae. |
| Pedido | Si ya hay un pedido en curso con ese producto. |
| Oferta de proveedor | Si algún proveedor lo ofrece. El nombre es un enlace directo a la oferta. |

**Filtros arriba de la tabla:** buscador, **Almacenes** (varios a la vez), **Suministrador**, **Solo sin cubrir** y **Con oferta**. Se pueden combinar.

> **Ruta de trabajo para enseñar:** tarjeta **Agotados** → luego **1 a 7 días** → botón **Solo sin cubrir** → botón **Con oferta** → pulsar el enlace de la oferta → pestaña **Propuesta & Pedido** → generar el pedido.

### 4. Más abajo en la página
- **Avisos:** proveedores que toca contactar y ofertas con productos urgentes por reabastecer. Son los mismos de la campana.
- **Proveedores de lo que más se vende:** de los 30 productos de mayor venta, qué proveedores los tienen. Si alguno no tiene proveedor, hay que asociarlo en una oferta.
- **Situación por almacén:** cómo está cada almacén suyo por franja. Un clic en el almacén filtra todo el panel.
- **Pedidos en curso:** dónde va cada pedido vivo.

> **Decir:** «Entren aquí cada mañana. Empiecen por los agotados, sigan por los de 1 a 7 días. Lo que dice *sin pedido* es lo que nadie está atendiendo.»
> «Cualquier producto se puede pulsar para ver su ficha completa, sin salir del panel.»

**Ojo, dos dudas típicas:**
- **«Sin oferta» no significa que el proveedor no lo venda.** Significa que ese producto no está asociado a una oferta vigente. Se arregla en la pestaña Asociación de la oferta.
- **Panel vacío:** casi siempre es que falta configurar los almacenes (bloque 1).

---

## 3. Ficha del producto (3 min)

**Idea en una frase:** un clic sobre cualquier producto abre, a la derecha, todo lo necesario para decidir si se pide o no. Se abre igual desde el Panel de Control, Catálogo, Ranking, Alertas y Reab. Directo.

| Qué mirar | Para qué sirve |
|---|---|
| Estado | Agotado, déficit, garantizado, exceso o sin ventas. |
| Cuánto queda y Cobertura | Existencia y para cuántos días de venta alcanza. |
| Vende por día de venta · Promedio diario real | Dos cifras aproximadas. La primera cuenta solo los días que sí vendió; la segunda cuenta también los días sin ventas. |
| Vendido en 30 días · Mes y día que más vendió | Ritmo reciente y temporadas fuertes. |
| Último reabastecimiento | Cuándo se pidió y recibió por última vez, y si hay uno en curso. |
| Proveedores que lo venden | Precio de cada oferta. El nombre abre la oferta. |

> **Decir:** «El código, el ID de tienda y el nombre se copian con un clic. Úsenlos para buscar el producto en otra vista.»

---

## 4. Otras vistas de consulta (5 min)

**Idea en una frase:** cada vista mira lo mismo desde otro ángulo.

| Vista | Úsenla para… |
|---|---|
| **Catálogo** | Consultar cualquier producto de sus almacenes: stock, ventas, estado del anuncio. |
| **Alertas** | Ver los productos de alta venta que están en déficit, por almacén. |
| **Ranking Ventas** | Saber qué es lo que más se vende. |
| **Reab. Directo** | Calcular cuánto pedir por almacén. Se eligen días mínimos (S.Mín) y días ideales (S.Ideal), y la columna **Sugerido** dice cuánto falta para llegar al ideal. |
| **Índices de Ventas** | Cambiar su configuración y ver el **Resumen de ventas** de un producto, o de todos, en las fechas que elijan. |

---

## 5. Proveedores y ofertas (10 min)

**Idea en una frase:** una oferta es la lista de precios de un proveedor. Todo pedido nace de una oferta.

### Proveedores
- Cada tarjeta muestra contacto, moneda, pedidos registrados y fecha del próximo contacto.
- **Marcar contactado hoy** deja constancia y alimenta la Agenda.
- Filtros rápidos: **Con pedidos / Sin pedidos**, **Toca contactar** y **Proveedores de lo más vendido**.
- Pueden editar y crear proveedores. Desactivar y eliminar queda para el administrador.

### La oferta, en tres movimientos
1. **Registrar:** Proveedores → **Ver ofertas** → **Registrar nueva oferta**. El nombre se llena solo (proveedor, fecha y número).
2. **Importar:** dentro de la oferta, pestaña **Importar**. Se sube el Excel, CSV o PDF. Revisar que Nombre, Precio y Moneda estén bien detectados.
3. **Asociar:** pestaña **Asociación**. Cada producto del proveedor se liga con su producto del catálogo. Si no existe en el catálogo, se marca **Producto Nuevo**.

| Al terminar de importar | Qué significa |
|---|---|
| Nuevos | Productos que no estaban. Hay que asociarlos. |
| Actualizados | Cambió algo, sobre todo el precio. Revisar los que subieron. |
| Sin cambios · No en nueva | Nada que hacer. Los productos que faltan en el archivo nuevo no se borran. |

> **Decir:** «Sin asociación no hay propuesta de pedido, y el producto tampoco aparece como *con oferta* en el Panel de Control. Asociar es lo que conecta todo.»

**Ojo:** si una importación se corta, se vuelve a subir el mismo archivo: solo se guarda lo que faltó, no se duplica nada.

---

## 6. De la oferta al pedido recibido ★ (20 min)

**Idea en una frase:** el pedido avanza siempre un paso a la vez, y el botón de arriba dice cuál es el siguiente.

### El camino completo
Oferta asociada → Propuesta & Pedido → Borrador → Revisión → Confirmado → Pagado → En tránsito → Recibido

La barra de seis etapas que aparece arriba de cada pedido:

| Etapa | Qué incluye |
|---|---|
| **Borrador** | Se puede ajustar o eliminar. |
| **Revisión** | 1. Revisión IC · 2. Revisor · 3. Aprobado · 4. Enviado al proveedor |
| **Confirmado** | Ya se revisó lo que el proveedor puede entregar. |
| **Pagado** | El pago queda registrado. Se paga antes del tránsito. |
| **En tránsito** | Salió de origen · En camino · Llegó a destino · Liberado de aduana |
| **Recibido** | Fin. Sale el cartel de flujo completado. |

### Quién hace qué
| Paso | Quién | Qué hace |
|---|---|---|
| Proponer | Comercial | En la oferta, pestaña Propuesta & Pedido: ajusta **Cant. Final** y pulsa **Generar Pedido**. |
| Enviar a revisión | Comercial | En el detalle del pedido, **Enviar a IC**. Desde ahí ya no cambia cantidades. |
| Revisión IC | Analista IC | Revisa y ajusta con **Editar**; envía al Revisor. |
| Aprobación | Revisor | Ajusta si hace falta y pulsa **Aprobar pedido**. La campana avisa al comercial. |
| Enviar al proveedor | Comercial | **Descargar Pedido PDF**, mandarlo al proveedor y marcar **enviado al proveedor**. |
| Confirmación | Comercial | Sube la respuesta del proveedor (pestaña Confirmación Proveedor) y decide línea por línea: **Acepto** o **Rechazo**. Luego **Confirmar pedido**. |
| Pago | Comercial | **Registrar pago**: referencia o factura y cantidades realmente pagadas. |
| Tránsito y recepción | Comercial | Avanza cada hito con el botón principal y cierra con **Marcar como recibido**. |

> **Decir:**
> «Si no ven botón de avance, ese paso no les toca: miren la etiqueta de estado y sabrán quién tiene el pedido.»
> «Los pasos no se saltan ni se retroceden. Si algo se hizo mal, lo corrige un administrador.»
> «Un pedido en revisión no se puede cambiar. Lo que haya que corregir lo cambian IC o el revisor desde Editar.»

**Ojo:**
- Los comerciales solo ven **sus propios pedidos**.
- Si un botón está apagado, casi siempre falta subir la confirmación del proveedor o guardar las decisiones.
- Si algo se interrumpe a mitad (importar, confirmar o pagar), se repite la acción: solo se guarda lo que faltó.

---

## 7. Agenda y campana (4 min)

**Idea en una frase:** la Agenda dice qué toca hacer y cuándo. La campana avisa cuando algo les toca a ustedes.

- **Agenda:** lista por días. Lo atrasado sale primero, en rojo. Filtros: Todos, Próximos contactos, Pagos pendientes y Contactos realizados. Cada evento lleva al proveedor o al pedido.
- **Campana 🔔 (arriba a la derecha):** avisa de pedidos aprobados listos para descargar, de proveedores a contactar y de ofertas con productos urgentes. Un clic en el aviso lleva directo al lugar.

> **Decir:** «Cuando contacten a un proveedor, márquenlo en Proveedores. Así la Agenda y los avisos siempre están al día.»

---

## 8. Cierre y reglas de oro (3 min)

1. Empezar el día por el **Panel de Control**: agotados primero.
2. Un producto sin oferta es un producto **sin asociar**.
3. El **botón principal** del pedido siempre dice qué sigue.
4. La **campana** y la **Agenda** avisan; no hace falta acordarse de todo.
5. Si sale un aviso rojo, **leer el motivo**: casi siempre dice qué hacer.

### Palabras que van a escuchar
| Palabra | Qué es |
|---|---|
| Cobertura | Días de venta que le quedan al stock. |
| Franja | Tramo de cobertura: agotado, 1 a 7, 8 a 30… |
| Índice de ventas | Promedio de unidades vendidas por día. |
| Oferta | Lista de precios de un proveedor. |
| Asociación | Ligar un producto del proveedor con el del catálogo. |
| Propuesta | Cantidades sugeridas por el sistema antes de generar el pedido. |
| IC | Inteligencia Comercial: el equipo que revisa las cantidades. |
| Tránsito | La mercancía ya pagada viaja hasta llegar. |

Si les surge una duda después: hay un manual de usuario dentro de la propia web, con cada paso explicado.
