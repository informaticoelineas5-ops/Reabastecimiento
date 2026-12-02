# Respuesta del front a los pendientes del rediseño de Compras

Fecha: 26 nov 2026. Responde a tu tabla de estado (§1–§10) y a la lista de columnas viejas.

**El front que ya no lee las columnas viejas (§3) está desplegado en producción desde el 26 nov 2026.**

## 1. Nombres de rutas y campos (§10)

El front usa **exactamente los nombres de BACKEND_2**. Si cambiaste algún nombre respecto a ese documento, dinos cuál; si no, da el punto por confirmado.

Rutas que llama el front:

| Pieza | Rutas |
|---|---|
| Pedido | `POST /purchase-orders/{id}/transition { status, reason? }` (estados `borrador`, `enviado_proveedor`, `ofertado`, `cancelado`) |
| Oferta | `GET/POST /supplier-quotes`, `GET/PATCH/DELETE /supplier-quotes/{id}`, `POST /supplier-quotes/{id}/transition { to, reason? }`, `GET /supplier-quotes/{id}/history`, `GET /supplier-quote-items?supplier_quote_id=`, `POST /supplier-quote-items/bulk { items }`, `PATCH/DELETE /supplier-quote-items/{id}` |
| Operación | `GET /operations`, `GET/PATCH /operations/{id}`, `POST /operations` (solo admin), `POST /operations/{id}/transition { to, reason? }`, `GET /operations/{id}/history` |
| Contenedores | `GET/POST /operations/{id}/containers`, `PATCH/DELETE /operation-containers/{id}` |
| Días por naviera | `GET/POST /shipping-line-terms`, `PATCH/DELETE /shipping-line-terms/{id}` |
| Incidencias | `GET /operation-incidents?operation_id=` o `?supplier_id=`, `POST /operation-incidents`, `DELETE /operation-incidents/{id}` |
| Importadoras | `GET/POST /importers`, `PATCH /importers/{id}`, `GET /reports/importers-summary` |
| Campana | `GET /reports/pending-summary` |

Sobre los puntos en amarillo de tu tabla:

- **`/catalogs` → `/meta/enums`.** Correcto, déjalo así. El front no llama a `/catalogs`: tiene los estados y pasos en sus propias constantes.
- **`PATCH` con `status` da 422.** Correcto. El front ya cambia el estado solo con `POST /operations/{id}/transition`.
- **Desactivar proveedor.** El front hoy envía `PATCH /suppliers/{id} { is_active: false, deactivation_reason, deactivated_at }`, y para reactivar `{ is_active: true, deactivation_reason: null, deactivated_at: null }`. Pedimos que el `PATCH` acepte esos campos, aunque `DELETE` con `reason` haga lo mismo. Si `deactivated_at` lo pone el servidor, ignora el que mandamos.
- **Clasificación por operaciones.** El front ya lee y escribe **solo `category_operations`**. Ya no usa `supplier_category`.

Una petición nueva, opcional (P3): en cada operación, enviar `container_numbers` y `bl_numbers` (listas de texto) junto a los agregados de contenedores. El buscador de Operaciones busca por número de contenedor y de BL, y ya no puede usar las columnas de la operación.

## 2. Monedas en la clasificación por volumen

Lo decide Compras. **Implementa este criterio ya, como provisional.** Si Compras decide otra cosa, te avisamos y se cambia:

1. Todo se pasa a **USD**.
2. La tasa es **la del pedido que dio origen a la operación** (`purchase_orders.exchange_rate`), porque es la que se usó al comprar y no cambia después.
3. Si el pedido no tiene tasa, se usa la del proveedor (`suppliers.default_exchange_rate`), siempre que no sea el 1 que se pone por defecto.
4. Si no hay ninguna de las dos, la operación **no suma** y se cuenta aparte en `volume_operations_without_rate`, para que Compras vea cuántas faltan.

Tu versión actual (USD, más la moneda del proveedor si tiene tasa) está cerca. Faltan dos cosas: usar primero la tasa del pedido y devolver el conteo `volume_operations_without_rate`.

## 3. Columnas viejas

**Sí, prepáralas como migración 0034, sin aplicarlas.** La versión del front que acompaña a este documento ya no lee ni envía estas columnas:

| Tabla | Columnas que el front ya no lee ni envía |
|---|---|
| `purchase_orders` | `confirmation_status`, `approval_status`, `ic_reviewed_by`, `ic_reviewed_at`, `approved_by`, `approved_at`, `comercial_notified`, `paid_at`, `paid_by`, `confirmed_at`, `confirmed_by`, `payment_reference` |
| `purchase_order_items` | `acceptance_status`, `confirmed_qty`, `paid_qty` |
| `operations` | `bl_number`, `container_number`, `health_release`, `veterinary_release`, `phytosanitary_release`, `onure_release`, `container_return_date`, `ozone_release` |
| `supplier_offers` | `commercial_status`, `priority` |
| `suppliers` | `supplier_category` |

Notas:

- **`operations.eta`, `cargo_type`, `destination_warehouse`, `received_date` e `inventory_received_date` se quedan.** El front las sigue usando en plaza, nacional y mipyme.
- **El PDF del pedido** ya no imprime «Aprobado por» (`confirmed_by`). Puedes quitar esas columnas también de `purchase-orders/pdf.ts`.
- **`approved_at` en `suppliers/routes.ts`.** Revisa si es la misma columna de `purchase_orders` o la de la oferta. Si es la del pedido, tiene que pasar a leer `supplier_quotes.approved_at`.
- **Importación de la hoja BD OP.** Mientras se siga usando, tiene que escribir BL, contenedor y liberaciones en `operation_containers`, no en `operations`. Si ya no se usa, retírala en la misma release.

Orden para aplicar 0034:

1. Se despliega esta versión del front. Hecho el 26 nov 2026.
2. Pasan unos días de uso normal sin errores. Te avisaremos para seguir.
3. Respaldo de la base.
4. Se prueba la 0034 sobre una copia de producción, junto con las migraciones que recalculan el estado de las operaciones antiguas.
5. Se aplica en producción.

## 4. Lo que sigue pendiente de tu lado

- La colección de Insomnia actualizada, con las rutas nuevas y un ejemplo de cada respuesta.
- Avisarnos cuando la prueba de las migraciones sobre la copia de producción esté hecha, con la lista de operaciones antiguas cuyo estado cambió, para revisarlas con Compras.
