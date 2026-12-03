# Reabastecimiento: registro de actividad, borrado lógico y columnas comunes

**Para:** backend de REAB · **De:** frontend REAB · **Fecha:** 3 de diciembre de 2026

## Por qué

El *Estándar de sistemas del departamento* (30-nov-2026) obliga a todo sistema a cumplir una lista antes de pasar a producción. Estos cuatro puntos solo los puede cumplir el servidor:

1. **Registro de actividad.** Obligatorio. Las acciones sensibles guardan quién, qué y cuándo, y ese registro no se puede editar desde el sistema.
2. **Borrado lógico.** *Propuesto* en el estándar. Los registros importantes se marcan como inactivos en lugar de borrarse.
3. **Columnas comunes.** *Propuesto*. Todas las tablas llevan identificador, fecha de creación, fecha de modificación y el usuario que creó o modificó el registro.
4. **Datos en la base central.** Obligatorio. Un schema propio en el PostgreSQL central del servidor, dentro del respaldo diario con restic.

El 1 y el 4 son obligatorios. El 2 y el 3 conviene hacerlos a la vez que el 1, porque tocan las mismas tablas.

**Lo que ya existe.** La API ya tiene la tabla `audit_log` y `GET /audit`, pero solo registra `supplier`, `supplier_offer` y `purchase_order` (ya lo señalamos en BACKEND_5 §4). Aparte, `supplier-quotes` y `operations` tienen su `GET …/{id}/history`, que solo guarda los cambios de estado. Variables, nomencladores, U/C, importadoras, contenedores e incidencias no dejan rastro.

**No pedimos una tabla nueva:** pedimos ampliar `audit_log` y `GET /audit` para que cumplan lo que sigue.

---

## 1. Registro de actividad (ampliar `audit_log`)

### Qué debe guardar cada registro

Si alguna columna ya existe con otro nombre, se queda como está; solo avísennos del nombre para leerla bien en la web.

| Columna | Tipo | Qué guarda |
|---|---|---|
| `id` | bigserial / uuid | |
| `occurred_at` | timestamptz | Hora del servidor, no la del navegador |
| `user_id` | text | `sub` del JWT del IS |
| `user_email`, `user_name` | text | Del JWT, copiados en el momento. Si el usuario cambia de nombre, el registro conserva el de entonces |
| `user_roles` | text[] | Roles de `api-reab` en ese momento |
| `action` | text | `create`, `update`, `delete`, `restore`, `status_change`, `approve`, `reject`, `import` |
| `entity` | text | Nombre del recurso en la API: `purchase_order`, `supplier`… (ver la lista abajo) |
| `entity_id` | text | |
| `entity_label` | text | Texto legible: código del pedido, nombre del proveedor… Así el historial se entiende aunque el registro se borre |
| `parent_entity`, `parent_id` | text | Para las líneas (`purchase_order_item` → `purchase_order`). Permite ver en el pedido los cambios de sus líneas |
| `changes` | jsonb | Solo los campos que cambiaron: `{ "campo": { "from": …, "to": … } }`. En `create`, los valores iniciales; en `delete`, los finales |
| `reason` | text | Motivo, cuando la acción lo pide (rechazo, devolución, desestimar) |
| `request_id` | text | El mismo `meta.requestId` de la respuesta, para cruzarlo con los logs |

Reglas:

- **Se escribe en el servidor, dentro de la misma transacción que el cambio.** Si el cambio falla, no queda registro; si el registro falla, el cambio no se aplica. El navegador nunca escribe en esta tabla. Hoy hay que revisarlo: BACKEND_10 detectó que se registraba `status_reason` en operaciones, una columna que no existe.
- **No se puede modificar.** No hay endpoints `PUT`, `PATCH` ni `DELETE` sobre ella, y el usuario de la base que usa la API no debe tener `UPDATE` ni `DELETE` sobre `audit_log`, solo `INSERT` y `SELECT`.
- **No se guardan secretos** en `changes`: contraseñas, tokens, claves ni credenciales de TKC. Los archivos subidos se registran por nombre y tamaño, no por contenido.
- **Las cargas masivas** (`…/bulk`, importar un catálogo) generan un solo registro `import` con el número de filas, no uno por fila.
- **Los cambios de permisos** los registra el IS, porque es donde se otorgan. REAB no tiene que hacer nada con ellos.

### Qué se registra

Todo `POST`, `PUT`, `PATCH` y `DELETE` de estos recursos, y cada cambio de estado:

| Recurso (`entity`) | Endpoints |
|---|---|
| `purchase_order`, `purchase_order_item` | `/purchase-orders`, `/purchase-order-items`, incluidos los cambios de estado y de subetapa del flujo |
| `supplier_offer`, `supplier_offer_item`, `supplier_offer_item_match` | Catálogos del proveedor y sus asociaciones |
| `supplier_quote`, `supplier_quote_item` | Ofertas, sus líneas y las revisiones de IC y de M/E |
| `operation`, `operation_container`, `operation_incident` | Operaciones |
| `supplier`, `supplier_contact`, `supplier_credit` | Proveedores |
| `importer`, `shipping_line_term` | Importadoras y condiciones de navieras |
| `nomenclator`, `system_variable` | Listas y variables del sistema (afectan a todos los cálculos) |
| `product_unit` | U/C |
| `competitor_price`, `external_invoice` | Precios de competidores y facturas externas |
| Propuestas y distribución de Bodegones y FF | Al confirmar o ejecutar |

No se registran las lecturas, las vistas y filtros guardados ni las preferencias personales.

### Endpoint de consulta

`GET /audit` (el que ya existe), con estos parámetros:

| Parámetro | |
|---|---|
| `entity`, `entity_id` | Historial de un registro concreto (la pestaña «Historial» de cada detalle) |
| `include_children=true` | Incluye los registros cuyo `parent_id` sea ese `entity_id`. Así, en un pedido aparecen también los cambios de sus líneas |
| `user_id`, `action`, `from`, `to` | Para la vista general |
| `page`, `pageSize`, `sortOrder` | Como el resto de la API. Por defecto, los más recientes primero |

Respuesta, con el sobre habitual: `{ data: [ { id, occurred_at, user_name, user_email, action, entity, entity_id, entity_label, parent_entity, parent_id, changes, reason } ], meta: { total, page, pageSize } }`.

Permisos:

- Con `entity` y `entity_id`: cualquiera que pueda ver ese registro puede ver su historial.
- Sin filtro de entidad (vista general): solo `admin`, `supervisor` y `auditor`.

Los `…/history` actuales de ofertas y operaciones pueden quedarse como están, o pasar a leer de `audit_log`. Lo que decidan nos sirve; solo avísennos si cambia el formato.

---

## 2. Borrado lógico

Afecta a los recursos que la web borra hoy de verdad: `suppliers`, `supplier-quotes`, `supplier-quote-items`, `operations`, `operation-containers`, `operation-incidents`, `shipping-line-terms` y `purchase-orders` (con sus líneas). También a `importers` y `nomenclators`, si se pueden borrar.

- Cada tabla lleva `deleted_at timestamptz null` y `deleted_by text null`. Si ya existe `is_active`, puede seguir usándose para «activo o inactivo» como dato de negocio, pero no para el borrado.
- `DELETE /x/{id}` pasa a ser **desactivar**: rellena `deleted_at` y `deleted_by` y registra `delete` en `audit_log`. La respuesta sigue siendo la misma, así que la web no se rompe.
- **Por defecto, los listados no devuelven los desactivados.** Con `?include_deleted=true` sí, para admin y supervisor.
- `POST /x/{id}/restore` reactiva el registro (admin y supervisor) y registra `restore`.
- **Las restricciones de unicidad** (códigos, nombres) deben ignorar los desactivados (índice parcial `WHERE deleted_at IS NULL`). Si no, no se puede crear de nuevo un proveedor con el nombre de uno desactivado.
- **Cascada:** desactivar un pedido desactiva sus líneas, y restaurarlo las restaura.
- **El borrado físico** queda solo como corrección directa en la base, con respaldo previo y aprobación del responsable del sistema, como dice el estándar en «Cambios en datos». Nunca desde la web.

Cuando esté, la web cambiará «Eliminar» por «Desactivar» y añadirá el filtro «Ver desactivados» con el botón «Reactivar».

---

## 3. Columnas comunes

En todas las tablas de REAB:

| Columna | |
|---|---|
| `id` | Ya existe |
| `created_at`, `updated_at` | `updated_at` actualizado por trigger en cada `UPDATE` |
| `created_by`, `updated_by` | Email (o `sub`) del JWT. Lo rellena el servidor; si lo manda el navegador, se ignora |

Hoy `created_by` existe en algunas tablas y `updated_by` casi en ninguna. Los registros antiguos pueden quedar con `null`.

---

## 4. Base de datos: tres preguntas

Para completar la ficha del sistema en el IS necesitamos saber:

1. ¿Dónde viven hoy los datos de la API de REAB? ¿En un schema propio (por ejemplo `reab`) del PostgreSQL central del servidor, o todavía en otro sitio (Supabase u otra base)?
2. ¿Ese schema entra en el respaldo diario con restic?
3. ¿Los cambios de estructura están versionados como migraciones en el repositorio del backend?

En la web ya no queda nada que lea del Supabase principal; la librería se quitó el 3-dic-2026. Solo quedan tres pantallas antiguas de importación, fuera del menú, que leen de un Supabase externo; está pendiente decidir si se eliminan.

---

## 5. Rol auditor: bloqueo en el servidor

El auditor puede ver y descargar todo, pero no modificar nada. Hoy esto solo lo bloquea la web, y el estándar pide que el permiso se compruebe en el servidor en cada acción.

- A cualquier `POST`, `PUT`, `PATCH` o `DELETE` de un usuario cuyo rol en `api-reab` sea `auditor`, la API responde **403**.
- Hay tres excepciones: `/support-requests` (incluido `/incidents`), sus filtros y vistas guardadas, y el refresco de sesión.
- Para leer, el auditor tiene el mismo alcance que `admin`: ve los registros de todos los comerciales y puede consultar `GET /audit` sin filtrar por entidad.

---

## Orden propuesto y cómo lo usará la web

| Orden | Qué | Qué hace la web |
|---|---|---|
| 1 | Ampliar `audit_log` a todos los recursos y `GET /audit` con los filtros de arriba | Pestaña «Historial» en pedido, oferta, operación, proveedor y catálogo, y una vista general para admin y auditor |
| 2 | Columnas `created_by`/`updated_by` | «Creado por» y «Modificado por» en las fichas |
| 3 | Borrado lógico y `restore` | «Desactivar», «Ver desactivados» y «Reactivar» |
| 4 | Respuestas de la sección 4 | Se anotan en la ficha del sistema y en el README |

Relacionado, en `CONTRATO_FRONT_SOLICITUDES.md`: `/support-requests` y `POST /support-requests/incidents` (incidencias automáticas), que también forman parte del estándar.
