# REAB · Rediseño del flujo de compras: cambios pedidos al backend

> Documento 2 de 2. Antes, leer `BACKEND_1_CONTEXTO_REDISENO_COMPRAS.md`.
> Convenciones que se mantienen: respuestas `{ data }` y `{ data, pagination }`; 422 ante claves desconocidas; los campos que calcula el servidor son de solo lectura; los errores usan el formato actual (`code`, `message`, `details`).
> Prioridad: **P1** = sin esto el front no puede cerrar el flujo · **P2** = completa el flujo · **P3** = mejoras.

## Índice

1. Catálogo del proveedor (`/supplier-offers`): P2
2. Pedido (`/purchase-orders`): P1
3. Oferta (`/supplier-quotes`, nuevo): P1
4. Operación (`/operations`): P1
5. Contenedores y plazos de Mariel: P1 / P2
6. Proveedores: P3
7. Importadoras: P3
8. Avisos y resúmenes: P2
9. Datos existentes (migración)
10. Qué necesitamos de vuelta

---

## 1. Catálogo del proveedor: `/supplier-offers` (P2)

La ruta y la tabla no cambian. Solo cambia el nombre en pantalla.

| Cambio | Detalle |
|---|---|
| `valid_until` obligatorio al **crear** | Los registros antiguos sin fecha siguen siendo válidos. |
| `commercial_status` y `priority` | **Dejan de usarse aquí**: pasan a la Oferta (§3). El front deja de enviarlos. Se pueden borrar cuando convenga. |
| `is_valid` (calculado) | `valid_until` es nulo o es igual o posterior a hoy. Filtro `?valid=true`. |
| `supplier_offer_items.discontinued` (bool, por defecto false) | Marca el producto que el proveedor ya no trae. Editable por PATCH. |
| **Búsqueda transversal** `GET /supplier-offer-items/search?q=&valid=true&pageSize=` | Busca por nombre, código interno o código del proveedor entre todos los catálogos. Devuelve por fila: `supplier_id`, `supplier_name`, `supplier_offer_id`, `offer_name`, `internal_product_code`, `product_name`, `supplier_product_code`, `unit_price`, `currency`, `valid_until`, `discontinued`. |

---

## 2. Pedido: `/purchase-orders` (P1)

El pedido solo se arma, se envía y espera su Oferta. La revisión, el pago y el tránsito salen del pedido.

**Estados (`status`)**

| Estado | Quién lo pone | Desde |
|---|---|---|
| `borrador` | al crear | — |
| `enviado_proveedor` | comercial dueño o admin | `borrador` |
| `ofertado` | **servidor**, al registrarse una Oferta con este `purchase_order_id` | `enviado_proveedor` |
| `cancelado` | comercial dueño o admin | `borrador`, `enviado_proveedor`, `ofertado` (si ninguna de sus Ofertas está aprobada) |

- Se eliminan como estados del pedido: `pendiente_ic`, `pendiente_revisor`, `aprobado`, `confirmado`, `pagado`, `salio_origen`, `en_camino`, `llego_destino`, `liberado_aduana`, `recibido` y `parcialmente_recibido`.
- Si `substage`, `approval_status`, `confirmed_at` o `confirmed_by` ya existen: el front deja de leerlos y se pueden retirar.
- Campos nuevos:
  - `origin`: `reposicion` | `catalogo`. Por defecto `reposicion`.
  - `supplier_offer_id`: uuid del catálogo de origen. Puede ir vacío.
- Líneas (`/purchase-order-items`): `acceptance_status`, `confirmed_qty` y `paid_qty` dejan de usarse. La cantidad confirmada vive ahora en la línea de la Oferta.
- `POST /purchase-orders/{id}/transition { status }` sigue igual, pero con la tabla de arriba.

---

## 3. Oferta: `/supplier-quotes` (nuevo, P1)

En pantalla se llama «Oferta». Es la respuesta del proveedor, que IC y M/E revisan y que, al aprobarse, crea la operación.

> **Sobre el nombre del recurso.** No usamos `/offers` porque ya existe en la API con otro significado: producto por proveedor, con `existencia_fisica` y `stock_tienda`, y el front lo sigue usando. Tampoco reutilizamos `/supplier-offers`, que pasa a ser el Catálogo (§1). Por eso el recurso nuevo es `/supplier-quotes`. Si preferís otro nombre libre, decidlo y el front se adapta.

### 3.1 Cabecera `SupplierQuote`

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `id` | uuid | servidor | |
| `code` | texto | servidor | Propuesta: `{supplier_code}-O{YY}{NN}` (consecutivo del año por proveedor, estable). Ejemplo: `EE97-O2603`. |
| `supplier_id` | uuid | sí | |
| `purchase_order_id` | uuid | no | Vacío si es una oferta directa. El pedido debe estar en `enviado_proveedor` u `ofertado` y ser del mismo proveedor. |
| `origin` | `pedido` \| `directa` | servidor | Se deduce de `purchase_order_id`. |
| `flow_type` | `importacion` \| `plaza` \| `mipyme_tcp` \| `nacional` | sí al aprobar | Por defecto, según el tipo de proveedor. Lo hereda la operación. |
| `company` | `ELINEAS` \| `SUMI` \| `TETE` | sí al aprobar | Lo hereda la operación. |
| `comercial` | id o nombre del usuario | por defecto, el del token | Responsable. |
| `merchandise` | texto | sí al aprobar | Resumen de la mercancía. Lo hereda la operación. |
| `received_date` | fecha | por defecto, hoy | Fecha en que el proveedor la presentó. |
| `valid_until` | fecha | **sí** | |
| `currency` | texto | sí | |
| `total_amount` | número | servidor | Suma de las líneas. |
| `payment_terms` | texto | no | Condiciones de pago. Lo hereda la operación. |
| `priority` | 1–5 | no | Viene del antiguo `commercial_status` del catálogo. |
| `document_url` | texto | no | Enlace al Excel o PDF original (carpeta «Ofertas» de Drive). |
| `analysis_url` | texto | no | Enlace al análisis de IC. Lo edita `analista`. |
| `notes` | texto | no | |
| `status` | ver §3.3 | servidor | Solo cambia por `/transition`. |
| `status_reason` | texto | servidor | Motivo del último rechazo o cierre. |
| `operation_id` | uuid | servidor | Se rellena al aprobar. |
| `comparison` | objeto | servidor | Ver §3.4. Se incluye en `GET /supplier-quotes/{id}`; en el listado, solo `comparison.summary`. |
| `created_by`, `created_at`, `updated_at` | | servidor | |

### 3.2 Líneas `SupplierQuoteItem`: `/supplier-quote-items` (con `POST /bulk`, como las demás)

| Campo | Tipo | Notas |
|---|---|---|
| `supplier_quote_id` | uuid | obligatorio |
| `purchase_order_item_id` | uuid | Puede ir vacío. Lo envía el front cuando ya sabe qué línea del pedido es. |
| `internal_product_code` | texto | Puede ir vacío si el producto es nuevo. |
| `supplier_product_code` | texto | |
| `product_name` | texto | obligatorio |
| `unit` | texto | |
| `offered_qty` | número | obligatorio |
| `unit_price` | número | obligatorio |
| `currency` | texto | Por defecto, la de la cabecera. |
| `is_new_product` | bool | |
| `notes` | texto | |

Las líneas **solo se pueden editar** en `en_proceso`, `pendiente_propuesta_comercial`, `rechazado_ic` y `rechazado_me`. A partir de `pendiente_ic` quedan bloqueadas (409), para que IC y M/E aprueben exactamente lo que vieron.

### 3.3 Estados y transiciones: `POST /supplier-quotes/{id}/transition { to, reason? }`

Valores de `status`, con su etiqueta en la hoja BD OP: `en_proceso` (EN PROCESO), `pendiente_propuesta_comercial`, `pendiente_ic`, `pendiente_me`, `aprobado`, `rechazado_ic`, `rechazado_me`, `concurrencia`, `no_prioridad`, `desestimado`.

| Desde | Hacia | Rol | Motivo obligatorio |
|---|---|---|---|
| `en_proceso` | `pendiente_propuesta_comercial` | comercial | no |
| `pendiente_propuesta_comercial` | `pendiente_ic` | comercial | no |
| `pendiente_ic` | `pendiente_me` | **analista** | no |
| `pendiente_ic` | `rechazado_ic` | **analista** | **sí** |
| `pendiente_me` | `aprobado` | **revisor** | no |
| `pendiente_me` | `rechazado_me` | **revisor** | **sí** |
| `rechazado_ic`, `rechazado_me` | `en_proceso` | comercial | no (corrige y vuelve a empezar) |
| `en_proceso`, `pendiente_propuesta_comercial` | `concurrencia`, `no_prioridad` | comercial | sí |
| `concurrencia`, `no_prioridad` | `en_proceso` | comercial | no |
| cualquiera salvo `aprobado` y `desestimado` | `desestimado` | comercial | **sí** |
| cualquiera | cualquiera | admin | **sí** |

- No se puede saltar ningún paso: cualquier otra transición devuelve 409 `INVALID_TRANSITION`.
- Para pasar a `pendiente_ic` hace falta al menos una línea. Para aprobar hacen falta `flow_type`, `company`, `merchandise` y `currency`; si falta alguno, 422 `MISSING_FIELDS` con `details.fields`.
- **Al pasar a `aprobado`, en una sola transacción:**
  1. Se crea la operación (§4) con `supplier_quote_id`, `supplier_id`, `purchase_order_id`, `flow_type`, `company`, `comercial`, `merchandise`, `total_amount`, `currency` y `payment_terms`. Su `status` es el **primer paso** de su tipo.
  2. Se rellena `operation_id` en la Oferta.
  3. Las demás Ofertas abiertas del mismo pedido pasan a `desestimado`, con el motivo «Se aprobó la oferta {code}».
  4. Respuesta: `{ data: SupplierQuote, operation: Operation }`.
- Historial: `GET /supplier-quotes/{id}/history` → `[{ who, when, from, to, reason }]`.

### 3.4 Comparación con el pedido (`comparison`, la calcula el servidor)

Solo existe si hay `purchase_order_id`. Las líneas se emparejan por `purchase_order_item_id`; si no lo hay, por `internal_product_code`, y si tampoco, por `supplier_product_code`.

```json
{
  "summary": {
    "lines_ordered": 40, "lines_offered": 37, "lines_missing": 4, "lines_added": 1,
    "qty_fill_rate_pct": 92.5,
    "total_ordered": 18250.00, "total_offered": 17410.00, "total_diff_pct": -4.6
  },
  "lines": [
    { "purchase_order_item_id": "…", "supplier_quote_item_id": "…", "internal_product_code": "…", "product_name": "…",
      "ordered_qty": 100, "offered_qty": 80, "qty_diff": -20, "qty_diff_pct": -20.0,
      "ordered_price": 1.20, "offered_price": 1.25, "price_diff_pct": 4.2,
      "last_paid_price": 1.18, "last_paid_diff_pct": 5.9,
      "match": "matched" }
  ]
}
```

`match` puede ser `matched`, `missing` (estaba en el pedido y no se ofertó) o `added` (se ofertó sin estar en el pedido). `last_paid_price` es el precio de la última Oferta aprobada de ese producto y proveedor.

### 3.5 Listado y filtros

`GET /supplier-quotes`, con los filtros `status`, `status_in`, `supplier_id`, `purchase_order_id`, `comercial`, `flow_type`, `origin`, `valid` (bool), `q` (código, proveedor o mercancía), `from`/`to` (sobre `received_date`). Orden por defecto: `-received_date`.

---

## 4. Operación: `/operations` (P1)

La operación ya existe: sus pagos, su historial y sus resúmenes siguen igual. Cambia lo siguiente.

| Cambio | Detalle |
|---|---|
| `supplier_quote_id` (uuid, solo lectura) | Vacío en las operaciones antiguas. |
| `POST /operations` | Solo **admin** (para cargar operaciones antiguas). Lo normal es que la cree la Oferta aprobada. |
| `status` ya no se cambia por PATCH | Se cambia con `POST /operations/{id}/transition { to, reason? }`. Un PATCH con `status` devuelve 422. |
| `flow_type` | `importacion` (incluye DAP) \| `plaza` \| `mipyme_tcp` \| `nacional`. |

### 4.1 Pasos por tipo (valor exacto de `status`, en este orden)

| `importacion` (incluye DAP) | `plaza` y `nacional` | `mipyme_tcp` |
|---|---|---|
| 1. Primer pago proveedor | 1. X Cargar | 1. Pago solicitado |
| 2. Producción | 2. X Confirmación Recogida | 2. Pagado |
| 3. Booking | 3. X Confirmación Entrega | 3. Transporte solicitado |
| 4. X salida barco | 4. Parcial *(opcional)* | 4. Compra recogida |
| 5. Tránsito | 5. Cargado | 5. Recibido almacén |
| 6. Def Importadora | | 6. Factura entregada |
| 7. Contratación Importadora | | |
| 8. Pago Importadora | | |
| 9. Liberación Importadora ¹ | | |
| 10. Canal Rojo ¹ *(opcional)* | | |
| 11. Extracción ¹ | | |
| 12. Recibido almacén ¹ | | |

- Para todos los tipos hay dos salidas: **`Desestimada`** (final) y **`Pospuesta`**. Al salir de `Pospuesta` se vuelve al paso guardado en `paused_from_status`. Las dos piden motivo.
- Se eliminan como pasos de la operación «Oferta en Proceso» y «Negociación proveedor», que ahora viven en la Oferta.
- Los pasos de `mipyme_tcp` salen del «Procedimiento de compras a TCP y Mipymes» del protocolo, pasos 4 a 13. Los nombres son provisionales y el front los mostrará tal cual.
- `nacional` no tiene procedimiento propio en el protocolo: usa los pasos de plaza.
- *Opcional* significa que la transición puede saltar ese paso.
- ¹ En `importacion`, los pasos 9 a 12 **no se avanzan a mano**: los calcula el servidor a partir de los contenedores (§5.3).

**Reglas de `/transition`:** solo se permite ir al paso siguiente (o saltar uno opcional). Cada transición queda en `/operations/{id}/history`. Puede hacerla el comercial responsable de la operación o el admin. Retroceder: solo admin, con motivo.

### 4.2 Datos obligatorios por paso (P2)

Si falta un dato para pasar al paso siguiente, la transición devuelve 422 `MISSING_FIELDS` con `details.fields`. Además, `GET /operations/{id}` incluye `missing_fields_next_step: [...]` para que el front avise antes de intentarlo. Propuesta inicial, mejor si se puede configurar en el servidor:

| Para pasar a | Requiere |
|---|---|
| Producción | 1.er pago registrado |
| X salida barco | al menos 1 contenedor |
| Tránsito | `ets` de la operación y `eta` en todos los contenedores |
| Contratación Importadora | `importer_id` |
| Pago Importadora | `legal_signed_date` |
| Cargado / Recibido almacén (plaza, nacional, mipyme) | `received_date` |

### 4.3 Campos que pasan al contenedor (solo `importacion`)

`bl_number`, `container_number`, `cargo_type`, `eta`, `health_release`, `veterinary_release`, `phytosanitary_release`, `onure_release`, `container_return_date`, `destination_warehouse`, `received_date` e `inventory_received_date` pasan al contenedor (§5). En la operación de importación quedan como **agregados de solo lectura**:

- `containers_count` y `containers_received`.
- `eta` = la ETA más próxima de los contenedores no recibidos.
- `port_alert` = el peor de sus contenedores.
- `days_since_arrival` = el del contenedor que llegó primero y aún no se ha recibido.

En `plaza`, `nacional` y `mipyme_tcp` no hay contenedores, y `received_date` y `destination_warehouse` siguen en la operación.

`ozone_release` sale de la operación: es una licencia de la importadora (§7).

---

## 5. Contenedores y plazos de Mariel (P1, salvo §5.4)

### 5.1 Recurso

`GET|POST /operations/{id}/containers` · `PATCH|DELETE /operation-containers/{containerId}` (o anidado; lo que resulte más cómodo).

| Campo | Tipo | Notas |
|---|---|---|
| `id`, `operation_id` | uuid | |
| `container_number` | texto | obligatorio |
| `bl_number` | texto | Se puede repetir entre contenedores. |
| `shipping_line` | texto | Naviera. Mejor si hay catálogo (§5.4). |
| `cargo_type` | `seco` \| `congelado` | Por defecto `seco`. |
| `etd` | fecha | |
| `eta` | fecha | Solo como guía. |
| `actual_arrival_date` | fecha | **Arribo real.** Es el inicio de los plazos. |
| `health_release`, `veterinary_release`, `phytosanitary_release`, `onure_release` | `pendiente` \| `ok` \| `no_aplica` | Por defecto `pendiente`. |
| `release_date` | fecha | Liberación por la importadora. |
| `red_channel` | bool | Por defecto false. |
| `extraction_date` | fecha | Salida de Mariel. |
| `return_date` | fecha | Devolución del vacío a la naviera. |
| `destination_warehouse` | texto | |
| `received_date` | fecha | Recibido en almacén. |
| `notes` | texto | |

### 5.2 Calculados por el servidor (solo lectura)

| Campo | Cálculo |
|---|---|
| `free_days_extract`, `free_days_return` | Según la tabla de §5.4 (naviera y tipo de carga). |
| `extraction_deadline` | `actual_arrival_date + free_days_extract` |
| `return_deadline` | `actual_arrival_date + free_days_return` |
| `days_left_extract` | Hasta `extraction_deadline`. Nulo si ya se extrajo o aún no ha llegado. |
| `days_left_return` | Hasta `return_deadline`. Nulo si ya se devolvió o aún no ha llegado. |
| `port_alert` | Nulo si no hay arribo real. `overdue_extraction` si no se ha extraído y `days_left_extract < 0`. `overdue_return` si no se ha devuelto y `days_left_return < 0`. `warning` si quedan `port_warning_days` días o menos (variable del sistema, por defecto 3). Si no, `ok`. |
| `stage` | Ver §5.3. |

### 5.3 Etapa del contenedor y estado de la operación

`stage` del contenedor, de mayor a menor avance:

1. `Recibido almacén`, si tiene `received_date`.
2. `Extracción`, si tiene `extraction_date`.
3. `Canal Rojo`, si `red_channel` es true.
4. `Liberación Importadora`, si tiene `release_date`.
5. `En puerto`, si tiene `actual_arrival_date`.
6. `En tránsito`, en cualquier otro caso.

En `importacion`, cuando la operación ya está en «Pago Importadora» o más adelante, su `status` es la **etapa menos avanzada** de entre sus contenedores, contando desde «Liberación Importadora». La operación incluye `containers_progress: { stage, done, total }`, por ejemplo «Extracción 2/3». Pasa a «Recibido almacén» cuando todos sus contenedores tienen `received_date`.

### 5.4 Días libres por naviera (P2)

`GET|POST|PATCH|DELETE /shipping-line-terms`. Lo edita el admin.

| `shipping_line` | `cargo_type` | `extract_days` | `return_days` |
|---|---|---|---|
| *(vacío = por defecto)* | seco | 15 | 30 |
| *(vacío = por defecto)* | congelado | 7 | 10 |

Los valores por defecto salen del protocolo de compras. Si una naviera no tiene fila propia, se usa la de por defecto.

---

## 6. Proveedores: `/suppliers` (P3)

| Cambio | Detalle |
|---|---|
| `code` obligatorio y único | Hoy hay códigos repetidos para proveedores distintos (por ejemplo, `EE118`, `MPM50` y `TCP13`, que avisa a diario el script «Sync API»). |
| Tres clasificaciones A–D, calculadas | `category_operations` (número de operaciones), `category_volume` (importe), `category_incidents` (incidencias; A = las menos). Período: `supplier_classification_months` (variable del sistema, por defecto 12). Mientras no haya un criterio definido, los cortes son los cuartiles entre los proveedores activos. El `category` actual queda como alias de `category_operations`. |
| Incidencias `/operation-incidents` | Campos: `operation_id`, `supplier_id`, `date`, `type` (`calidad` \| `cantidad` \| `retraso` \| `documentos` \| `otro`), `description` y `created_by`. |
| Desactivar sin borrar | `is_active`, `deactivation_reason`, `deactivated_at`. El DELETE de proveedores se desactiva. |
| Revisión semestral | Filtro `?no_contact_since=YYYY-MM-DD` (sobre la fecha del último contacto). |
| Historial de precios | `GET /suppliers/{id}/price-history?internal_product_code=&limit=4`: últimas líneas de Ofertas aprobadas, con su `unit_price` y su variación (%) respecto a la anterior. |

---

## 7. Importadoras: `/importers` (P3)

Son los campos de la hoja «BD Imp» que el front ya muestra con datos simulados:

| Campo | Tipo |
|---|---|
| `address` | texto |
| `contacts` | `[{ name, position, phone }]` (hasta 6) |
| `contract_e`, `contract_s` | bool (contrato firmado con Elíneas o con Sumi) |
| `ozone_license` | bool |
| `ozone_license_notes` | texto (productos que cubre) |

Además, `GET /reports/importers-summary` debe devolver por importadora: `operations`, `last_operation_date` y `avg_days_release`.

---

## 8. Avisos y resúmenes (P2)

`GET /reports/pending-summary`: contadores para el usuario del token (el front pinta los que le tocan a su rol):

```json
{ "quotes_pending_ic": 3, "quotes_pending_me": 1, "my_quotes_rejected": 2,
  "my_operations_missing_fields": 4, "containers_port_warning": 2, "containers_port_overdue": 1,
  "catalogs_expiring_15d": 5 }
```

Si existe `GET /catalogs`, conviene que sirva también `quote_statuses` y `operation_steps` (por `flow_type`), para que el front no los tenga escritos a mano. Si no existe, el front los mantiene en su código.

---

## 9. Datos existentes

| Datos | Qué hacer |
|---|---|
| Pedidos de prueba en estados que desaparecen | Se pueden **borrar** (son de prueba, como ya se acordó). Si se prefiere conservarlos: los de revisión o aprobados pasan a `borrador`, `enviado_proveedor` se queda igual, y de `confirmado` en adelante pasan a `ofertado`. |
| `supplier_offers.commercial_status` y `priority` | Se descartan (eran de prueba). |
| Operaciones de importación con `bl_number` o `container_number` | Cada una genera **un contenedor** con sus campos (§4.3). `actual_arrival_date` = `eta` solo si la operación ya pasó de «Tránsito». |
| Operaciones en «Oferta en Proceso» o «Negociación proveedor» | Pasan a «Pospuesta», con el motivo «Estado retirado: revisar». |
| Operaciones antiguas | Se quedan con `supplier_quote_id = null`. |

---

## 10. Qué necesitamos de vuelta

1. Confirmar los nombres de rutas y campos, o decir cuáles cambian.
2. Orden de entrega. Sugerimos: **§2 + §3 + §4.1 + §5.1–5.3** primero (P1); después §4.2, §5.4, §1 y §8 (P2), y al final §6 y §7 (P3).
3. La colección de Insomnia actualizada con cada bloque.
4. Si algo de esto choca con el modelo actual, avisar antes de implementarlo para buscar una salida.
