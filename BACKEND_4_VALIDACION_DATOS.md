# Validación de Datos: listas desplegables gestionables (`/nomenclators`)

Fecha: 26 nov 2026. Prioridad P2.

## 1. Contexto

Los comerciales tienen en su hoja una pestaña «V.Datos» con las listas de los desplegables. En REAB esas listas estaban fijas en el código y para añadir un valor había que desplegar. En la reunión pidieron poder ampliarlas desde el sistema.

- Nombre en la web: **«Validación de Datos»**. En la API: **`/nomenclators`**.
- **Por ahora solo las gestiona el admin.** Lo más probable es que después se abra a los comerciales, así que el permiso debe poder cambiarse sin tocar código (ver §4).
- **Solo se añade, se ordena y se desactiva. Nunca se borra ni se renombra.** Los registros guardan el texto del valor; si se renombrara o borrara, los registros viejos quedarían apuntando a algo que ya no existe.
- **Quedan fuera** las listas que mueven lógica: países, estados, pasos de operación, tipos de operación, tipo de carga (seco/refrigerado, decide los días de Mariel), roles y la clasificación A–D. Importadoras, proveedores y navieras ya tienen su propia pantalla.

## 2. Las listas (`list_key`)

| `list_key` | Nombre en la web | `extra` | Dónde se usa (campo) |
|---|---|---|---|
| `tipo_proveedor` | Tipo de proveedor | `{ flow_type }`: tipo de operación por defecto (`importacion`, `plaza`, `nacional`, `mipyme_tcp`) | `suppliers.supplier_type` |
| `tipo_comercializacion` | Tipo de comercialización | — | `suppliers.comercializacion_type` (texto separado por comas) y `comercializacion_types` (lista) |
| `productos_global` | Productos global | — | `suppliers.productos_global` (lista) |
| `productos_especificos` | Productos específicos | — | `suppliers.productos_especificos` (lista) |
| `cargo` | Cargo del contacto | — | `suppliers.cargo_1` … `cargo_5` |
| `frecuencia_contacto` | Frecuencia de contacto | `{ days }`: días hasta el próximo contacto; `null` = no se programa | `suppliers.contact_frequency` |
| `empresa` | Empresa | — | `supplier_quotes.company`, `operations.company` |
| `moneda` | Moneda | — | `currency` en ofertas, operaciones, pagos, créditos y precios de la competencia; `suppliers.default_currency` |
| `condicion_pago` | Condición de pago (incluye las de DAP) | — | `supplier_quotes.payment_terms`, `operations.payment_terms` |
| `forma_pago` | Forma de pago | — | `method` de los pagos de la operación |
| `almacen` | Almacén de destino | — | `operations.destination_warehouse`, `operation_containers.destination_warehouse` |
| `transportista` | Transportista | — | `operations.forwarder`, **solo como sugerencia** (ese campo admite también navieras) |

Si ya usas `frecuencia_contacto` para programar el próximo contacto, toma los días de `extra.days` en vez de los fijos. Lo mismo para el tipo de operación por defecto de la oferta con `extra.flow_type`.

## 3. Modelo

Tabla `nomenclator_values`:

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `list_key` | text | Uno de los de §2. Si llega otro, 422. |
| `value` | text | El texto que se guarda en los registros. **No se puede cambiar** (422 si llega en un `PATCH`). Se guarda sin espacios al inicio, al final ni dobles. |
| `sort_order` | int | Orden en el desplegable. |
| `is_active` | bool | `false` = ya no sale en los desplegables, pero los registros que lo tienen lo siguen mostrando. |
| `extra` | jsonb, nullable | Solo en las listas que lo usan (§2). |
| `created_at`, `created_by`, `updated_at`, `updated_by` | | |

Único: (`list_key`, `lower(value)`). Un duplicado da **409** con el mensaje «Ese valor ya está en la lista».

## 4. Rutas

| Ruta | Quién | Qué hace |
|---|---|---|
| `GET /nomenclators?list_key=&include_inactive=true` | Cualquier usuario con sesión | Sin `list_key` devuelve todas las listas. Sin `include_inactive` solo devuelve los activos. Orden: `list_key`, `sort_order`, `value`. En `meta` incluye **`can_edit`** (booleano) para el usuario actual. |
| `POST /nomenclators { list_key, value, extra?, sort_order? }` | Con permiso | Si no llega `sort_order`, se pone al final. |
| `PATCH /nomenclators/{id} { is_active?, sort_order?, extra? }` | Con permiso | Nada más se puede cambiar. |
| `DELETE /nomenclators/{id}` | — | **405.** Se desactiva con el `PATCH`. |

**Permiso:** variable del sistema `nomenclator_editor_roles`, una lista de roles con `["admin", "supervisor"]` por defecto. Cuando decidan que los comerciales también pueden, basta con añadir `"comercial"`. El front ya decide si muestra los botones según `meta.can_edit`, así que no habrá que tocarlo.

Cada cambio va al historial de auditoría: quién, cuándo y el valor antes y después.

## 5. Validación en los registros

Al **crear o cambiar** uno de los campos de §2 (menos `transportista`), el valor tiene que existir y estar **activo** en su lista. Si no, 422 con el código `INVALID_NOMENCLATOR`, por ejemplo: `{ field: "supplier_type", value: "...", list_key: "tipo_proveedor" }`.

- Si un `PATCH` deja el campo **igual que estaba**, no se valida. Así los registros viejos con un valor desactivado o escrito a mano se pueden seguir editando en sus otros campos.
- En las listas de valores (productos, comercialización), cada elemento nuevo tiene que ser válido. Los que ya estaban no se validan.

## 6. Carga inicial

Siembra las listas con la **unión** de:

1. Los valores actuales del front, que están en `src/data/catalogos.js` (te paso el archivo si lo necesitas).
2. Las columnas de la hoja «V.Datos»: Tipo proveedor, Tipo Comercialización, Productos global, Productos específicos, Cargo, Frecuencia Proveedor, Empresa, Moneda, Condición Pago y Condiciones Pago DAP (las dos en `condicion_pago`), Forma Pago, Almacenes y Transportistas.
3. Los valores distintos que ya existan en la base en los campos de §2, para que ningún registro quede con un valor fuera de lista.

**Los registros no se tocan.** La carga inicial solo crea filas en `nomenclator_values`; no cambia ningún valor guardado en proveedores, ofertas ni operaciones. Cada valor que ya exista en la base tiene que quedar en su lista, tal como está escrito:

- Si solo se diferencia de un valor de la hoja en mayúsculas o espacios (por ejemplo «Juridico» y «Jurídico», o «Mensual » con espacio al final), entra como valor **desactivado**. El registro lo sigue mostrando, pero ya no se ofrece para registros nuevos.
- Los valores raros que encuentres entran también **desactivados**. Mándanos la lista, para que Compras decida si se activan.

Valores iniciales de `extra`:
- Frecuencia: Semanal 7, Frecuente 15, Mensual 30, Bimensual 60, Trimestral 90, Descontinuado `null`.
- Tipo de proveedor: Mipyme y TCP → `mipyme_tcp`; Emp Nacional y Emp Mixta → `nacional`; los demás → `importacion`.

## 7. Qué ya hace el front

- Pantalla «Validación de Datos» en el menú Admin, para admin y supervisor.
- Todos los desplegables de §2 leen de `GET /nomenclators`. Si la ruta da 404, funcionan en modo de prueba con las listas del código. Si un registro tiene un valor desactivado o fuera de lista, el desplegable lo sigue mostrando para no perderlo.
- El cargo del contacto y la moneda del proveedor pasaron de texto libre a desplegable.
