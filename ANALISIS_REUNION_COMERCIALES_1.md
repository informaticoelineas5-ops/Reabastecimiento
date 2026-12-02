# Análisis de la reunión con comerciales — Audio 1 (`reunion.aac`, 1 h 17 min)

Fuente: `C:\Users\infor\Downloads\reunion_transcripcion.txt` (Whisper `small`, sin separar hablantes).
Las marcas `[hh:mm:ss]` remiten a esa transcripción para volver a escuchar el fragmento.

## 0. Lee esto primero: fiabilidad

- La transcripción es **de baja calidad**: muchas frases están deformadas («perreo», «ofertaje», «gama de la actecimiento»…) y hay tramos enteros ininteligibles. Lo que va aquí es lo que se puede **deducir con razonable seguridad**; cada punto lleva su confianza: **A** (se entiende claro), **M** (se entiende por contexto), **B** (es una conjetura; verificar escuchando).
- **No hay hablantes separados.** Atribuyo por rol solo cuando el contexto lo permite: *quien presenta el sistema* (desarrollo), *IC* (Inteligencia Comercial), *comerciales*, *otros*. «Julio» aparece como un comercial que lleva las operaciones DAP.
- Este audio **no cubre la mayoría de las 48 preguntas** (estados de oferta, M/E, ELY, semáforo de Mariel, ETA vencida, créditos, avisos, permisos…). Es probable que estén en el audio 2. Aquí solo hay respuestas parciales a unas 14.

## 1. Qué es reunión y qué es fondo

| Tramo | Contenido | Tipo |
|---|---|---|
| 00:00:00 – 00:12:35 | Cómo es el proceso (pedido, oferta, compra, pago, factura), tipos de operación, papel de IC | **Reunión** (con ruido) |
| 00:12:36 – 00:13:10 | Café, huevos, «voy a empezar a tomar notas» | Fondo |
| 00:13:10 – 00:29:04 | Pedido vs oferta, confirmación del proveedor, código del proveedor, existencia global, productos nuevos, historial de pedidos | **Reunión** |
| 00:29:05 – 00:36:51 | Casi ininteligible (frases sueltas, «30 %»); probable pausa, ruido o alucinación del modelo | Fondo / no fiable |
| 00:36:52 – 00:44:45 | Pagos (hasta tres), nomencladores editables, normalización de datos, cuándo nace la operación | **Reunión** |
| 00:44:46 – 00:45:50 | Charla suelta («Daniela», «la tarjeta») | Fondo |
| 00:45:51 – 00:53:30 | Oferta ↔ operación, varios contenedores, módulos, toma de precios | **Reunión** |
| 00:53:31 – 01:11:20 | Tipos de proveedor y de compra, categoría A–D, métricas de tiempos, ranking | **Reunión** |
| 01:11:21 – 01:16:54 | Gimnasio, creatina, «a las 10 de la noche», «Carlos me preparó un pan» | Fondo |

## 2. Respuestas a las 48 preguntas, por rondas del artefacto

Estado: **Parcial** = algo se dijo; **—** = no se trató en este audio.

### Ronda 1 · Lo que define el flujo
| # | Estado | Lo que se dijo | Tiempo | Conf. |
|---|---|---|---|---|
| 46 Cuándo nace la operación | Parcial | El comercial/IC hace el proceso de la oferta; al aprobarse sale el **pedido**, se lo manda al proveedor; el proveedor devuelve una **oferta ya definitiva**, «yo la vuelvo a subir y a eso se convierte en una operación». Es decir, la operación nace con la oferta final/confirmada, no durante la negociación. | 00:42:07–00:42:30 | M |
| 47 Logística pedido vs operación | — | No se habló. | | |
| 48 Oferta ↔ operación | Parcial | «Un ID, una oferta»: cada oferta tiene su operación. Una operación puede tener **varios contenedores**: ofertas muy grandes no caben en uno, se llena uno y luego el otro, todo bajo la **misma operación** con «cantidad de contenedores» y un número y fecha por cada uno. | 00:46:14–00:50:46 | M |
| 13 Los 14 + 5 pasos | Parcial | Hay **dos tipos de operación: compra en plaza e importación**; también se nombra DAP como tipo propio. «Son cambios diferentes… no es exactamente igual.» No se revisaron los pasos. | 00:04:04–00:04:26, 00:57:12 | M |
| 14 Quién cambia cada estado | — | | | |
| 1 Estados de oferta | — | | | |
| 2 «M/E» | — | | | |
| 3 «ELY» | — | | | |
| 7 Categoría A–D | Parcial | **Hoy se calcula por cantidad de operaciones** (histórico desde 2021; los datos de 2024 son incompletos, desde 2025 la base es más firme). Se debate si debería ser por **volumen financiero** o por **incidencias** (demoras de contenedor, afectaciones), porque «no es lo mismo comprarle un millón a uno que 26 veces mil pesos». No se resolvió quién la define («lo van a definir los comerciales»). | 01:00:46–01:10:00 | M |
| 26 «Precio razonable» (20 %) | — | Hay un tramo sobre costos (FOB, flete, seguro) pero no se entiende bien. | 00:20:54–00:21:50 | B |

### Ronda 2 · Precio, existencia y plazos
| # | Estado | Lo que se dijo | Tiempo | Conf. |
|---|---|---|---|---|
| 24 Precio de la competencia | Parcial | IC lo tiene en cuenta al decidir la mejor oferta; existe una **«tabla de toma de precios»** y una hoja BD que «calcula el precio al cual lo debes vender». No se dice quién lo anota ni cada cuánto. | 00:08:05, 00:51:53–00:53:30 | B |
| 25 Con qué precio se compara | — | | | |
| 28 Almacenes origen | Parcial | **Se reabastece para todos los almacenes** y se necesita «existencia de todo, de todos los productos». | 00:16:57–00:17:14 | M |
| 29 Días de cobertura para transferir | — | | | |
| 15 Pasos tras el pago | — | | | |
| 16 Semáforo de Mariel | — | | | |
| 17 ETA vencida | — | | | |
| 18 «-» y «X» de liberaciones | — | | | |
| 20 Pagos | Parcial | **Hasta tres pagos** por operación; se discute qué pasa si hubiera más. Nada sobre forma de pago ni importadora CUP/MLC/USD. | 00:38:00–00:38:17 | B |
| 4 Quién cambia el estado de oferta | — | | | |

### Ronda 3 · Operaciones, proveedores y existencia
| # | Estado | Lo que se dijo | Tiempo | Conf. |
|---|---|---|---|---|
| 19 ONURE y ozono | — | | | |
| 21 Estadía de contenedores | — | | | |
| 22 Contenedor mixto | Parcial | Se habló de **un proveedor con varios contenedores**, no de un contenedor con varios proveedores. Sigue sin respuesta. | 00:46:44–00:50:46 | M |
| 9 Frecuencia de contacto | — | | | |
| 10 Varios tipos de comercialización | Parcial | **Tipo de proveedor y tipo de compra son cosas distintas.** Un proveedor extranjero puede venderte «por AP, en plaza o importación». Tipos de proveedor: empresa extranjera, nacional, mixta, mipyme, TCP y **cooperativa** (alguien señala que faltaba). | 00:57:12–00:59:26 | M |
| 11 Códigos repetidos | — | Sí se dijo que el **código del proveedor es obligatorio** (ver §4). | | |
| 27 Competidores por producto | — | | | |
| 30 Comprar vs transferir | — | | | |
| 31 Cobertura mín/máx | — | | | |
| 6 Vencimiento de la oferta | Parcial | Piden **guardar la fecha de la oferta** que manda el proveedor. No se habla de fecha de validez. | 00:26:36–00:26:46 | M |

### Ronda 4 · Compras pequeñas, créditos, pedidos y documentos
| # | Estado | Lo que se dijo | Tiempo | Conf. |
|---|---|---|---|---|
| 8 Evaluación $ | — | | | |
| 5 «Concurrencia» | Parcial | Se habla de un **«pliego»**: «no haces un pliego, pero se llama pliego… es una tabla donde tú comparas»; «va a venir con la nueva regulación». Parece un cuadro comparativo de ofertas, aún no obligatorio. | 00:09:41–00:10:22 | B |
| 32, 33, 34 Compras pequeñas/imprevistas/de prueba | — | | | |
| 35 Créditos | — | | | |
| 37 Qué ve el analista | Parcial | IC quiere ver el **historial de pedidos al proveedor**: unidades pedidas y **variación de precio en los últimos 4 pedidos** (si subió, bajó o igual). | 00:27:57–00:29:04 | A |
| 38 PDF «ofertas anteriores» | — | | | |
| 40 Fotos | — | | | |
| 41 Documentos | — | | | |

### Ronda 5 · Para cerrar
| # | Estado | Lo que se dijo | Tiempo | Conf. |
|---|---|---|---|---|
| 42 Avisos | — | | | |
| 43 Reportes necesarios | Parcial | Reporte por proveedor y año con **tiempos**: pago → recibido, tránsito, recibido ← ETA, etc. Y **ranking de proveedores por cantidad de operaciones y por precio**. | 01:07:26–01:08:47 | M |
| 44 Quién ve qué | — | | | |
| 12 Desactivar proveedor | — | | | |
| 23 Fechas TKC/Versat | — | | | |
| 36 Datos de importadoras | — | | | |
| 39 Tiempo de un pedido | — | | | |
| 45 PA y PD | — | | | |

## 3. Decisiones y acuerdos (con rol por contexto)

| # | Decisión / compromiso | Quién | Tiempo | Conf. |
|---|---|---|---|---|
| D1 | El proceso es el mismo para todos: **pedido (lo genera el comercial) → oferta del proveedor → compra → pago → factura**. | Quien presenta | 00:03:02–00:03:18 | M |
| D2 | Se distinguen tipos de operación (DAP, compra en plaza, importación) porque llevan datos distintos; la importación lleva contenedor, fecha de salida y llegada y pagos. | Quien presenta | 00:04:04–00:05:30 | M |
| D3 | **El código del proveedor es obligatorio** en cada producto; sin él no se puede comparar la oferta con el pedido. | Varios | 00:16:11–00:16:24 | M |
| D4 | Para un producto nuevo sin código se **inventa un código provisional** hasta que el proveedor dé el suyo. | Comerciales | 00:24:06–00:24:33 | B |
| D5 | **Se reabastece con la existencia de todos los almacenes**: el *código* identifica el producto; el *ID* diferencia la oferta de cada almacén. (Es lo que ya construimos.) | Quien presenta | 00:16:57–00:17:24 | M |
| D6 | Inventario recibe un **listado de productos sin cantidades** (conteo a ciegas) y luego se concilia. | Varios | 00:15:50–00:16:04 | M |
| D7 | Se guarda el **historial de pedidos por proveedor** con variación de precio de los últimos 4. «Eso lo puedo hacer.» | Quien presenta, a petición de IC | 00:28:27–00:28:40 | A |
| D8 | Una oferta = una operación; una operación puede tener **varios contenedores**. | Varios | 00:46:14–00:50:46 | M |
| D9 | La categoría de proveedor **sigue siendo por número de operaciones** por ahora; cambiarla queda abierto. | Quien presenta | 01:02:44–01:02:54 | M |
| D10 | Tipo de proveedor y tipo de compra son campos distintos. | Varios | 00:58:59–00:59:12 | M |
| D11 | Piden **vistas de filtro guardadas** («creas vistas de filtro para que te filtres»). | Comerciales | 01:04:10–01:04:15 | B |
| D12 | Piden que los **nomencladores se puedan ampliar desde el sistema** (listas desplegables con «agregar nuevo»), sin romperlo; hubo desacuerdo sobre el riesgo. | Comerciales / desarrollo | 00:38:41–00:39:40 | B |

## 4. Cambios que afectan a REAB

### 4.1 Contradicciones con lo ya construido (revisar primero)
1. **Orden «oferta → pedido».** Nuestro esquema (y la Propuesta/Pedido) parte de una oferta del proveedor. En la reunión se dice que el flujo puede ir **en ambos sentidos**: «de parte del proveedor mediante una propuesta… o puede ir al revés, yo hacia el proveedor» (00:00:00), y en el reabastecimiento **primero se hace el pedido y el proveedor lo devuelve como oferta/confirmación** (00:03:09, 00:13:39–00:14:39). Es la contradicción más importante. *Conf. M.*
2. **Cuándo nace la operación.** Nuestros estados empiezan en «Oferta en proceso» y «Negociación proveedor», anteriores al pedido. Según la reunión, la operación nace con la **oferta definitiva del proveedor** (00:42:22–00:42:30). Esos dos estados, y probablemente «Primer pago…» antes de la confirmación, no serían de la operación. *Conf. M.*
3. **Un solo contenedor.** El front y el backend manejan `bl_number` y `container_number` únicos. La reunión pide **varios contenedores por operación**, cada uno con número y fecha, más una «cantidad de contenedores». Requiere un cambio de modelo (lista de contenedores). *Conf. M.*
4. **Vocabulario «pedido».** En la reunión «pedido» es lo que se pide al proveedor y «oferta» su respuesta; también se mencionan «pedidos que se generan por la web» que llegan a inventario (00:11:28). Conviene cerrar un glosario antes de seguir cambiando pantallas.

### 4.2 Confirma lo ya hecho
- Existencia global por *código* e *ID Tienda* por almacén (D5).
- Tipos de proveedor incluyendo cooperativa (ya están en el libro).
- Hasta tres pagos por operación.
- Categoría por cantidad de operaciones.
- Métricas de tiempo (pago→recibido, tránsito, recibido−ETA) por proveedor.

### 4.3 Nuevo (funcionalidad o campos)
| Qué | Dónde | Estado |
|---|---|---|
| Lista de contenedores por operación (número, BL, fechas) | Operaciones / backend | Pedir al backend |
| Historial de pedidos por proveedor y variación de precio (últimos 4) | Propuesta, Pedido, Proveedor | Front + backend |
| Fecha de la oferta del proveedor y poder **desactivar productos que ya no trae** (ej. Pucara) | Ofertas | Por revisar |
| **Confirmación del proveedor** (Excel) importada y comparada con el pedido, mostrando diferencias de cantidad | Pedido | Nuevo |
| Código provisional para productos nuevos sin código | Catálogo/Ofertas | Nuevo |
| Nomencladores editables por el usuario | Varias | Decisión pendiente (riesgo) |
| Vistas de filtro guardadas por usuario | Varias | Parcial: ya existen en algunas pantallas |
| Ranking de proveedores por operaciones y por precio; tiempos por proveedor y año | Reportes / Proveedores | Backend (`/reports/…`) |
| Módulos del flujo: 1.º IC, 2.º aprobación, 3.º ejecución | Roles y navegación | Aclarar (00:51:27–00:51:42, B) |

## 5. Dudas que quedaron abiertas

1. ¿El flujo va siempre «pedido → oferta» en el reabastecimiento y «oferta → pedido» en la primera compra? ¿Cómo se refleja en el sistema?
2. ¿Quién y cuándo crea la operación exactamente: al subir la confirmación del proveedor?
3. Qué pasa con más de **tres pagos**.
4. ¿La categoría de proveedor debe incorporar **volumen financiero** e **incidencias**, y quién la define?
5. «Pliego/concurrencia»: ¿es obligatorio con la nueva regulación y qué debe contener?
6. Qué es «la MIME es una operación [¿suya?]» (00:03:25): ¿las mipymes siguen otro flujo? No se entiende.
7. De dónde sale el precio de la competencia y quién lo anota.
8. Qué tipo de «nomencladores» y quién podría agregarlos.
9. Contenedor mixto con varios proveedores.
10. Las preguntas no tratadas en este audio (ver tabla §2): seguramente en el audio 2.

## 6. Qué haría yo ahora
1. Analizar el **audio 2** y completar la tabla de las 48.
2. **Volver a transcribir ambos con el modelo `medium`** (más lento, más fiable) al menos en los tramos 00:00–00:29 y 00:37–01:11, donde está todo lo útil.
3. Antes de tocar el código, validar con los comerciales los puntos 4.1.1 a 4.1.3.
