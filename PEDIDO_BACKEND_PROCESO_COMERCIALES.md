# Pedido al backend: proceso real de los comerciales de compras

**Para:** equipo de backend / especialista de BD · **De:** frontend REAB · **Fecha:** 2026-11-16

## Contexto general (leer primero)

- Tras la capacitación vimos que REAB cubre solo una parte del proceso real de los comerciales (oferta → propuesta → pedido). El resto (pagos, embarque, documentos, cartera de proveedores) lo llevan hoy en un Google Sheet («26 CC Comerciales Compra») y en grupos de chat. Habrá reuniones dos veces por semana con ellos para ajustar el sistema.
- **Decisión de arquitectura:** el servidor se encarga de **enviar la información y de los cálculos pesados** que de verdad ralentizarían el navegador (I.AVG según los índices elegidos, agregados tipo tabla dinámica, importación de archivos, exportaciones, validación y generación de ids). El cliente (SPA) **sigue filtrando y ordenando en el navegador** las listas ya cargadas (catálogo, ranking, panel, proveedores, ofertas, pedidos): eso es barato y no hace falta moverlo al servidor.
- **Mientras tanto el front ya avanzó** con los campos nuevos de los puntos 1 y 2: intenta enviarlos y, si el servidor responde 422 «Unrecognized keys», los guarda provisionalmente en el navegador. En cuanto el servidor los acepte, el siguiente guardado los sube solo. **Por favor mantened exactamente estos nombres** (o avisadnos si cambian).
- Convenciones: nombres en inglés `snake_case`, fechas ISO-8601, dinero como decimal en string o número con moneda explícita, errores 422 con detalle por campo (como hoy).
- Prioridad sugerida: **P1** (bloquea lo siguiente): 1, 2, 3, 4, 14 · **P2**: 5, 6, 7, 9, 10 · **P3**: 8, 11, 12, 13, 15.

---

## 1. Campos nuevos en `Supplier` (cartera de proveedores) — P1

**Contexto.** La hoja «BD C.Prov» de los comerciales tiene ~250 proveedores con datos que REAB no guarda: categoría A–D, frecuencia de contacto y totales de operaciones. Los comerciales escriben la categoría a mano hoy; el criterio parece ser el volumen de operaciones (26 proveedores «A» generan ~470 operaciones, 145 «D» casi ninguna). Existe una tarea pendiente suya de «hacer un script para la clasificación de proveedores». Además, 14 proveedores tienen más de un tipo de comercialización (p. ej. «Importación, DAP»); hoy se guarda como texto separado por comas en `comercializacion_type`.

**Pedido.**
- Aceptar en `POST/PATCH /suppliers`:
  - `supplier_category`: `"A" | "B" | "C" | "D" | null`.
  - `contact_frequency`: `"Semanal" | "Frecuente" | "Mensual" | "Bimensual" | "Trimestral" | "Descontinuado" | null`.
  - `next_contact_reason`: string | null (ya pedido antes; sigue pendiente).
- Devolver en `GET /suppliers` y `GET /suppliers/{id}` campos **calculados por el servidor** (solo lectura): `operations_total`, `operations_by_year` (`{"2024":n,"2025":n,"2026":n}`), `last_operation_date`, y `suggested_category` (A–D calculada con la regla que acordemos con los comerciales; mientras tanto, una propuesta: por percentiles de `operations_total`). Los totales salen de las operaciones del punto 3, no de contar nombres.
- `comercializacion_type`: aceptar también un arreglo `comercializacion_types: string[]` (y seguir devolviendo el texto con comas por compatibilidad).
- Filtros en `GET /suppliers`: `?supplier_category=`, `?contact_frequency=`, `?comercial=`, `?supplier_type=`, `?is_active=`, `?search=`.

---

## 2. Campos nuevos en `SupplierOffer` (seguimiento comercial de la oferta) — P1

**Contexto.** La hoja «BD OP» tiene 457 ofertas con un **estado comercial** distinto del `status` técnico de REAB (draft/imported/…): `APROBADO` (106), `DESESTIMADO` (218), `RECHAZADO IC`, `RECHAZADO M/E`, `PENDIENTE IC`, `PENDIENTE M/E`, `PENDIENTE PROPUESTA COMERCIAL`, `CONCURRENCIA`, `NO PRIORIDAD`, `EN PROCESO`. También prioridad (1–5), notas de Compras y de Inteligencia Comercial (IC) y el enlace al análisis de IC. Los comerciales decidieron estandarizar estas columnas (hoy vacías) y añadir validaciones.

**Pedido.**
- Aceptar en `POST/PATCH /supplier-offers`: `commercial_status` (enum de los 10 valores anteriores, exactamente con ese texto), `priority` (entero 1–5), `purchase_notes` (texto), `ic_notes` (texto), `ic_analysis_url` (URL).
- Devolverlos en las lecturas y permitir filtrar: `?commercial_status=`, `?priority=`, `?comercial=` (el comercial del proveedor), `?valid=` (vigente / por vencer / vencida, calculado en servidor).
- Registrar el **historial de cambios** de `commercial_status` (quién, cuándo, de→a) — ver punto 14.
- Roles: comercial y admin escriben `commercial_status`/`priority`/`purchase_notes`; analista IC escribe `ic_notes`/`ic_analysis_url`; revisor y auditor solo leen.

---

## 3. Entidad nueva `Operation` (operación de compra / «M.I») — P1

**Contexto.** Es el corazón de lo que REAB aún no cubre. Cada comercial lleva una fila por operación en «BD 26 M.I» (99 operaciones en 2026, ~46 columnas): desde el primer pago hasta la facturación. Hay cuatro flujos con hojas distintas (importación/DAP, compra en plaza, mipyme/TCP, empresa nacional); conviene **una sola entidad con `flow_type`**. Una operación corresponde normalmente a un pedido de REAB (`PurchaseOrder`) ya pagado.
El **ID actual (`EE97-2601`) se arma en la hoja según la posición de la fila**, así que cambia si alguien ordena o borra filas: debe generarlo el servidor.

**Pedido.** Crear `Operation` con CRUD (`/operations`) y estos campos:
- Identidad: `id` (uuid), `code` generado por el servidor con el formato `{supplier_code}-{YY}{NN}` (p. ej. `EE97-2601`; `NN` consecutivo del año, **estable**, nunca por posición), `flow_type` (`importacion|plaza|mipyme_tcp|nacional`), `company` (`ELINEAS|SUMI|TETE`), `supplier_id`, `purchase_order_id` (nullable), `merchandise` (texto), `origin_country`, `comercial`.
- Estado: `status` con los valores reales de «Estado Operación»: `Oferta en Proceso, Negociación proveedor, Primer pago proveedor, Producción, Booking, X salida barco, Tránsito, Def Importadora, Contratación Importadora, Pago Importadora, Liberación Importadora, Canal Rojo, Extracción, Recibido almacén, Desestimada, Pospuesta` (+ `X Cargar, X Confirmación Recogida, X Confirmación Entrega, Cargado, Parcial` para plaza). Con transiciones permitidas y `status_history`.
- Fechas: `ets`, `eta`, `received_date` (recepción en almacén), `invoiced_tkc_date`, `invoiced_versat_date`, `inventory_received_date`, `legal_submitted_date`, `legal_signed_date`.
- Logística: `bl_number`, `container_number`, `importer` (importadora; FK a un catálogo), `forwarder` (transportista), `destination_warehouse` (`Thaba|Latino|…`), `container_return_date`.
- Documentos (checklist por operación): `docs_delivered_economia`, `health_release`, `veterinary_release`, `phytosanitary_release` (booleanos o `pendiente|ok|no_aplica`).
- Pagos: arreglo `payments[]` hasta 3 cuotas por operación — `{n, date, amount, currency, method, status}` — y `payment_terms` (condición, p. ej. «30% confirmación / 70% arribo a Mariel»); más los pagos a la importadora `importer_payment` con `amount_mlc`, `amount_usd`, `amount_cup`.
- Calculados **por el servidor, solo lectura** (hoy son fórmulas de la hoja y se corrompen, 11 de 99 filas dan valores absurdos como `-46062`): `paid_pct` (% pago ejecutado), `days_payment_to_received`, `days_in_transit` (ETA − ETS), `days_payment_to_eta`, `days_eta_to_received`.
- Endpoints: `GET/POST /operations`, `GET/PATCH/DELETE /operations/{id}`, `POST /operations/{id}/payments`, `GET /operations/{id}/history`. Filtros: `flow_type, status, comercial, supplier_id, company, eta_from/to, overdue=true`. Devolver la lista completa (el orden y el filtrado fino los hace el cliente).
- Roles: comercial ve/edita **solo sus operaciones**; supervisor/admin todas; auditor y revisor solo lectura; inventario puede registrar `inventory_received_date`.

---

## 4. Alertas de tiempos de puerto («semáforo de Mariel») — P1

**Contexto.** El protocolo de los comerciales fija plazos: extraer el contenedor en Mariel en **15 días (seco) / 7 días (congelado)** desde la llegada y devolverlo a la naviera en **30 / 10 días**; pasarse genera recargos. En 2026 el promedio real entre llegada y recepción es **16 días**, o sea, ya se incumple de media. Hoy lo pintan a mano en colores en la hoja.

**Pedido.** En cada `Operation` (y en el listado) devolver, calculado por el servidor: `cargo_type` (`seco|congelado`, campo editable), `days_since_arrival`, `port_alert` (`ok|warning|overdue_extraction|overdue_return`), `eta_overdue` (bool: ETA pasada y no recibida; hoy 18 de las 46 operaciones abiertas), y `GET /operations?port_alert=overdue_extraction`. Umbrales configurables en servidor (no fijos en el front).

---

## 5. Eventos de Agenda calculados en servidor — P2

**Contexto.** La Agenda del front arma hoy los eventos en el navegador (contactos programados, ofertas por vencer, etc.) leyendo listas completas. Con las operaciones aparecen nuevos tipos (ETA vencida, pago pendiente, extracción) y la frecuencia de contacto por proveedor (punto 1). Al marcar «contactado», el front ya programa el próximo contacto sumando los días de `contact_frequency`.

**Pedido.** `GET /agenda/events?from=&to=&comercial=&types=` que devuelva eventos listos para pintar: `{id, type, date, title, subtitle, severity, link_entity, link_id}` con tipos `contacto_programado`, `oferta_por_vencer`, `oferta_vencida`, `eta_vencida`, `pago_pendiente`, `extraccion_pendiente`, `devolucion_contenedor`. Filtrado por el rol y el comercial del usuario (excluye proveedores inactivos). Y regla en servidor: al crear un `SupplierContact` el servidor calcula `next_contact_date = hoy + días(contact_frequency)` si el proveedor tiene frecuencia (hoy lo hace el front).

---

## 6. Endpoints de resumen (equivalente a sus «tablas dinámicas») — P2

**Contexto.** Los comerciales toman decisiones con tablas dinámicas del Sheet: operaciones por comercial / categoría / tipo, ofertas por estado, tiempos promedio por origen, importadoras más usadas. Es agregación pura y no debe hacerse descargando todo.

**Pedido.** `GET /reports/suppliers-summary?group_by=comercial|category|type|commercialization`, `GET /reports/offers-summary?group_by=commercial_status|comercial|month` (conteos y % de aprobadas/desestimadas), `GET /reports/operations-summary?group_by=origin|supplier|importer|month|status` (conteo, monto por moneda y promedios de `days_in_transit`, `days_payment_to_received`, `days_eta_to_received`), `GET /reports/importers-summary`. Todos con `from/to`, respuesta `{rows:[…], totals:{…}}`.

---

## 7. Cálculo de I.AVG y derivados (lo pesado) — P2

**Contexto.** El navegador calcula `I.AVG` según los índices elegidos por el usuario, y a partir de él la cobertura en días, el estado (Agotado/Déficit/Garantizado/Exceso/Sin ventas) y la Propuesta Ideal, **sobre todas las filas** de `indg_ap_sub`. Es lo único que realmente pesa y se repite en cada vista (Catálogo, Panel, Ranking, Propuesta de Bodegones). **El filtrado y el orden de esas filas se quedan en el cliente**: solo pedimos que el servidor entregue ya calculado lo que hoy se calcula en el navegador.

**Pedido.** Añadir a `/api/reports/indg_ap_sub` (o un endpoint nuevo `/replenishment/products`) parámetros y columnas calculadas:
- Parámetros: `indices=` (lista de índices para el I.AVG, p. ej. `promMax2,promNoFestivas`), `coverage_threshold=` (días), `target_days=`.
- Columnas devueltas: `iavg`, `coverage_days`, `stock_status` (enum anterior), `ideal_proposal` (unidades), `tendencia`.
- Esas columnas se devuelven **en todas las filas** (el cliente filtra y ordena por ellas en el navegador, no hace falta filtro ni orden por columnas calculadas en el servidor).
- **Precios por plataforma, por producto:** incluir en cada fila de `indg_ap_sub` los precios de cada plataforma donde se vende el producto (p. ej. `precios_plataforma: [{plataforma, precio_venta, precio_directa, precio_tienda}]`, o columnas por plataforma si es más cómodo), junto al `precio_costo`. Con eso el front puede mostrar y comparar sin consultar reportes distintos (ver también punto 11).

---

## 8. Descarga eficiente de listados (el filtro y el orden siguen en el cliente) — P3

**Contexto.** Catálogo, Ranking, Panel, Ofertas y Pedidos bajan lotes de 500 y el navegador filtra y ordena lo ya cargado; **eso se mantiene**. Lo que sí ayuda es que bajar el conjunto completo sea rápido.

**Pedido.** En los listados REAB (`purchase-orders`, `supplier-offers`, `suppliers`, `operations`, `offer-items`, `product-matches`) y en `indg_ap_sub`: (a) permitir `page_size` mayor (hasta 2000–5000); (b) devolver siempre `pagination.total`; (c) opcional `?updated_since=` (o ETag) para refrescar solo lo cambiado en lugar de bajar todo; (d) que filtrar por cualquier columna visible no dé 400 cuando se use `filter=col:val`.

---

## 9. Importación de ofertas en el servidor — P2

**Contexto.** El navegador lee los Excel/PDF de las ofertas (varias hojas, formatos libres), normaliza códigos y nombres, y compara con la oferta anterior para marcar nuevos/cambiados. Falla o se vuelve lento con archivos grandes y la lógica de duplicados vive en el cliente. Hoy el caso «mismo código de proveedor con distinto nombre» solo se avisa.

**Pedido.** `POST /supplier-offers/{id}/import` (multipart: archivo xlsx/csv/pdf, opción `sheets=` o todas) que devuelva un **informe** `{rows_total, valid, invalid, new, changed, unchanged, possible_duplicates[], errors[]}` y deje las filas guardadas. Reglas en servidor: normalizar (mayúsculas, espacios, acentos, ceros a la izquierda en códigos); duplicado exacto = mismo `supplier_product_code`; **posible duplicado** = mismo código con nombre distinto, o mismo nombre normalizado con código distinto, o similitud alta; comparar contra la oferta anterior del mismo proveedor (precio, nombre, nuevos y desaparecidos). Modo `dry_run=true` para previsualizar sin guardar. Importar varias hojas en una sola oferta.

---

## 10. Exportaciones generadas en el servidor — P2

**Contexto.** Excel, PDF y CSV de Catálogo, Ranking, Panel, Pedidos y Ofertas se generan en el navegador con las columnas visibles y los filtros activos; se queda sin memoria con tablas grandes y el PDF de pedidos agrupado por proveedor es pesado.

**Pedido.** Añadir `GET …/export?format=xlsx|csv|pdf&columns=a,b,c` a los listados anteriores, respetando los mismos filtros y orden de la lista, y descarga directa (o `202 + url` si tarda). PDF de pedido: `GET /purchase-orders/{id}/pdf?group_by=supplier`.

---

## 11. Bandera de margen en la Propuesta — P3

**Contexto.** Regla del protocolo: «se reabastece todo lo que debe reabastecerse y exista un proveedor que lo venda a un precio razonable: por debajo de la competencia y que podamos venderlo un 20 % más caro». Hoy el front no puede evaluarla: no tenemos precio de la competencia y los precios (costo, venta, directa, tienda) vienen de reportes distintos.

**Pedido.** (a) Confirmar si existe algún dato de **precio de la competencia** por producto y dónde. (b) Para cada línea de oferta/propuesta devolver `margin_pct` (venta − costo)/costo con los precios de plataforma correctos, `margin_ok` (≥ umbral configurable, por defecto 20 %) y, si hay competencia, `below_competition`. Los precios por plataforma y producto se piden en el punto 7; aquí basta usarlos para el cálculo.

---

## 12. Validación y normalización de datos de entrada — P3

**Contexto.** En el Sheet los montos aparecen como `8,395.83`, `16643,90`, `570.100.00` o `$20 800`, hay fechas rotas (`-46062`), monedas vacías (15 de 99) y nombres escritos distinto. Eso hará fallar cualquier carga o cálculo.

**Pedido.** En todos los endpoints de escritura: montos como número decimal (no texto con separadores), `currency` obligatoria cuando hay monto (`CUP|MLC|USD|EUR`), fechas ISO válidas dentro de rango, `payments` coherentes (la suma no puede superar el total acordado), y mensajes 422 por campo. Rechazar en vez de guardar basura.

---

## 13. Sincronización con el Sheet de los comerciales — P3

**Contexto.** Hoy un Apps Script de Google («Sync API») corre cada día a las 7:48 y agrega a REAB los proveedores nuevos de la hoja. El 28-oct agregó 17 y **desde entonces repite cada día los mismos 10 avisos** «el ID ya existe en la BD con otro nombre» (p. ej. `EE118`, `MPM50`, `TCP13`) sin que nadie los resuelva: son IDs reutilizados para proveedores distintos. Mientras los comerciales sigan usando el Sheet, hace falta una vía fiable; a medio plazo REAB debe ser la fuente de verdad.

**Pedido.** (a) Endpoint `POST /suppliers/bulk` con `dry_run` y un informe `{created, updated, conflicts[]}` que el script (o el propio backend) pueda llamar; (b) lista de **conflictos de código** consultable: `GET /suppliers/code-conflicts`; (c) decidir con nosotros quién es el dueño del dato de cada campo para no pisarnos; (d) impedir códigos duplicados (único por `code`).

---

## 14. Historial de cambios y notificaciones — P1

**Contexto.** El proceso real se coordina por ~12 grupos de chat («Confirmación compra», «Pagos facturas», «BL Contenedores», «Entrada contenedores fotos»…). Para sustituirlos REAB necesita saber quién cambió qué y avisar a quien le toca. Hoy el front calcula las notificaciones de la campana consultando pedidos cada 30 s.

**Pedido.** (a) Registro de auditoría: `GET /audit?entity=&entity_id=&from=&to=` con `{who, when, field, from, to}` para ofertas, operaciones, pedidos y proveedores. (b) Notificaciones: `GET /notifications` (del usuario, con `read`), `POST /notifications/{id}/read`, creadas por el servidor ante eventos: oferta aprobada/rechazada, pedido pendiente de IC o de revisión, pago registrado, ETA vencida, extracción pendiente, recepción. Idealmente con `?since=` o un canal de tiempo real (SSE/WebSocket) para quitar el sondeo.

---

## 15. Migración del histórico desde el Sheet — P3

**Contexto.** Hay datos valiosos que deben entrar a REAB para no empezar de cero. Todo está en un único libro de Google Sheets de los comerciales, compartido en solo lectura: **«26 CC Comerciales Compra»**, ID `1EJmFVYSQ3eFvuHkFF22IgNBZHzYG3q0y45jmEHRzC0g` (https://docs.google.com/spreadsheets/d/1EJmFVYSQ3eFvuHkFF22IgNBZHzYG3q0y45jmEHRzC0g). Las hojas que son fuente de datos llevan el prefijo **BD**; las que empiezan por **TD** son tablas dinámicas (resúmenes) y **no se migran**.

| Hoja (pestaña) | Qué contiene | Filas aprox. | Va a |
| --- | --- | --- | --- |
| `BD OP` | Ofertas de proveedores con estado comercial, prioridad y notas (desde enero 2026) | 457 | `SupplierOffer` (punto 2) |
| `BD C.Prov` | Cartera de proveedores (código, tipo, comercialización, comercial, categoría, contactos) | ~249 | `Supplier` (punto 1). Ya la sincroniza el script «Sync API»: comprobar contra lo existente |
| `BD 26 M.I` | Operaciones de importación 2026 (~46 columnas) | 99 | `Operation` con `flow_type=importacion` (punto 3) |
| `BD 25 M.I` | Operaciones de importación 2025 | ~97 | `Operation` con `flow_type=importacion` |
| `BD 24 M.I` | Operaciones de importación 2024 | ~69 | `Operation` con `flow_type=importacion` |
| `BD C.Plaza` | Compras en plaza | ~107 | `Operation` con `flow_type=plaza` |
| `BD C.MPM/TCP` | Compras a mipymes y TCP | hoja de ~705 filas | `Operation` con `flow_type=mipyme_tcp` |
| `BD C.ENac` | Compras a empresa nacional | hoja de ~1143 filas | `Operation` con `flow_type=nacional` |
| `BD Imp` | Catálogo de importadoras | ~58 | catálogo `importer` (punto 3) |
| `BD Créditos a favor` | Créditos a favor con proveedores | ~27 | `SupplierCredit` (abajo) |

Las cifras son el tamaño de la hoja y pueden incluir filas vacías o de totales; el importador debe saltarlas y reportarlas. Ignorar `Notas`, `Protocolo`, `Sync API`, `PA`, `PD` y `Prueba!lester`. La hoja `V.Datos` (validación de datos) no se migra, pero sus listas son los catálogos del punto 2.

**Pedido.** Un importador de una sola vez (script o `POST /admin/import/{offers|operations|credits|importers}` con `dry_run`) que:
- mapee las columnas de cada hoja anterior a las entidades de los puntos 2 y 3;
- normalice (punto 12) y vincule cada fila a su proveedor por código;
- devuelva un informe de filas rechazadas para corregir con los comerciales.

Los códigos de operación del Sheet (p. ej. `EE97-2601`) se guardan como `legacy_code`; el servidor genera los suyos (punto 3). Entidad adicional para créditos: `SupplierCredit {supplier_id, operation_code?, reference_doc, amount, currency, concept, status(Pendiente|Liquidado), settled_by_doc}`.

---
