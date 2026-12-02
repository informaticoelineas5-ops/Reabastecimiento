# Revisión de la colección del 26 nov 2026

Revisamos la colección contra el front. En general coincide con BACKEND_2, 3 y 4. Quedan estos puntos.

## 1. Desactivar proveedor

El front ya usa `DELETE /suppliers/{id}` con `{ "reason": "…" }`. Si responde 409 (ya estaba desactivado), lo damos por bueno. Para reactivar seguimos usando `PATCH /suppliers/{id}` con `{ "is_active": true }`.

Confirma por favor:
- Que el `DELETE` guarda `deactivation_reason` y `deactivated_at`, y que el `GET /suppliers` los devuelve.
- Que el `PATCH` con `is_active: true` borra los dos campos.

## 2. `/reports/offers-summary` cuenta el estado viejo

Agrupa por `commercial_status` y cuenta APROBADO, DESESTIMADO y RECHAZADO IC / M/E. Ese estado era el de los catálogos (`/supplier-offers`) y ahora es de solo lectura. El estado real de una Oferta vive en `/supplier-quotes` (`status`: `aprobado`, `desestimado`, `rechazado_ic`, `rechazado_me`…).

Tal como está, el informe no cuenta las Ofertas nuevas. Debería contar sobre `supplier_quotes`:
- `group_by` = `status`, `comercial` o `month` (de `received_date`).
- El `comercial` sale de la Oferta, no del proveedor.

El front todavía no lo usa, así que no hay prisa, pero conviene arreglarlo antes de que alguien lo consulte.

## 3. Texto viejo en `POST /purchase-orders/{id}/recalculate`

La descripción todavía dice que `analista` y `revisor` pueden recalcular los pedidos en `pendiente_ic` o `pendiente_revisor`. Esos estados ya no existen en el pedido (`borrador`, `enviado_proveedor`, `ofertado`, `cancelado`), y analista y revisor ya no tocan pedidos.

Hay que corregir la descripción y revisar que los roles de la ruta sean los mismos del `PATCH`: `comercial` en sus borradores, y `admin` y `supervisor`.

## 4. Auditoría de Validación de Datos

En BACKEND_4 §4 pedimos que cada cambio en `nomenclator_values` (alta, activar o desactivar, orden, `extra`) quedara en el historial de auditoría: quién, cuándo, y el valor antes y después. En `GET /audit` solo aparecen `supplier`, `supplier_offer` y `purchase_order`.

Confirma por favor que esos cambios se registran y con qué `entity` salen (proponemos `nomenclator`), para poder filtrarlos.

## 5. Forma de dos respuestas (para confirmar)

El front ya usa estas dos rutas. Como la colección no trae ejemplos de respuesta, leemos los campos así; si alguno se llama distinto, avísanos.

**`GET /supplier-offer-items/search`**, una fila por línea:
`id`, `offer_id`, `offer_name`, `supplier_name`, `supplier_product_code`, `supplier_product_name`, `offered_cost`, `currency`, `min_qty`, `pack_multiple`, `valid_until`, `discontinued`, `internal_product_code` y `internal_product_name` (del emparejado). Paginación en `pagination.totalItems` / `hasNextPage`.

**`GET /suppliers/{id}/price-history`**, una línea por Oferta aprobada:
`internal_product_code`, `product_name`, `unit_price`, `currency`, `change_pct` (la variación en %), `supplier_quote_id`, `quote_code` y la fecha de aprobación (`approved_at`). Si las agrupas por producto (`[{ internal_product_code, product_name, lines: [...] }]`), también lo leemos.
