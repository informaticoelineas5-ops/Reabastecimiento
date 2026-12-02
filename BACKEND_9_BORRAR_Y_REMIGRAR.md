# Borrar lo migrado y volver a correr la migración

## 1. Tablas que llenó la migración (vaciar enteras)

Respeta el orden: primero las tablas hijas.

| # | Tabla | Paso de BACKEND_7 que la llena | Nota |
|---|---|---|---|
| 1 | `supplier_quote_history` | 3 (BD OP) | Historial de estados de las Ofertas |
| 2 | `supplier_quote_items` | 3 | La migración no crea líneas; se vacía por si acaso |
| 3 | `supplier_quotes` | 3 | Las 423 Ofertas |
| 4 | `supplier_credits` | 4 | Los 21 créditos |
| 5 | `operation_containers` | 2 | Contenedores creados desde «No. BL/Contenedor» |
| 6 | Cuotas de pago de las operaciones (la tabla donde se guarden los `payments`) | 2 | |
| 7 | `operation_incidents` | — | La migración no crea ninguna, pero dependen de las operaciones |
| 8 | Historial de operaciones (lo que devuelve `/operations/{id}/history`) | 2 | |
| 9 | `operations` | 2 | Las 520 operaciones |
| 10 | `importers` | 1 | Las 55 importadoras |
| 11 | `suppliers` **solo donde `is_external = false`** | 0 | Los 249 de la carga vieja, los sincronizados, los 46 `SR…` y `PNoReg` |

Borra también las entradas de **auditoría** (`/audit`) y las **notificaciones** que apunten a esos registros. Si no, quedan avisos de cosas que ya no existen.

## 2. Datos de prueba que dependen de los proveedores (vaciar)

Son datos de prueba. Si no se borran, quedan apuntando a proveedores que ya no existen.

| Tabla | Qué es |
|---|---|
| `offer_item_price_history`, `offer_item_matches`, `supplier_offer_item_matches`, `replenishment_proposals`, `offer_bodegones` | Lo que depende de los catálogos |
| `supplier_offer_items`, `supplier_offers` | Los 86 catálogos de prueba |
| Historial de estados de los pedidos, `purchase_order_items`, `purchase_orders` | Los pedidos de prueba |
| `supplier_contacts` | Historial de contactos con proveedores |
| `supplier_variable_overrides` | Variables por proveedor |

## 3. NO borrar

| Tabla | Por qué |
|---|---|
| `suppliers` con `is_external = true`, `external_invoices` y sus ítems, eventos y documentos | Distribución Externos ya está en uso |
| `bodegon_product_origin`, `origin_stock`, `distributions`, `product_aliases`, `product_units`, `params` | Bodegones y U/C; no dependen de los proveedores de compras |
| `nomenclator_values` | Validación de Datos: se conservan los cambios del admin. El paso 5 solo **añade** valores que falten. |
| `system_variables`, `shipping_line_terms`, `user_preferences`, `saved_filters`, usuarios | Configuración |
| `offers`, `products`, `inventory_snapshots` | Existencias de tienda; no son de esta migración |

## 4. Después de borrar

1. **Comprueba los choques con externos.** Antes de crear proveedores, revisa que ningún código de BD C.Prov coincida con el de un proveedor externo (`is_external = true`). Si alguno coincide, no lo crees y avísanos con la lista.
2. **Corre la migración completa** (pasos 0 a 5 de BACKEND_7), cada paso primero con `dry_run=true`. En el paso 0 la tabla de proveedores (no externos) está vacía, así que todos se crean desde BD C.Prov con su código de la hoja. Ya no hay códigos viejos con los que chocar.
3. **Aplica los dos ajustes de BACKEND_8 §4:**
   - `valid_until` **vacío** en las Ofertas migradas que siguen abiertas (`en_proceso`, `pendiente_propuesta_comercial`, `pendiente_ic`, `pendiente_me`, `concurrencia`). En las cerradas puede quedar como está.
   - `legacy_code` como filtro propio (`legacy_code`, `legacy_code_like`) y dentro de la búsqueda libre `q`, en `/supplier-quotes` y `/operations`.
4. Las clasificaciones A–D de los proveedores se recalculan con las operaciones nuevas.

