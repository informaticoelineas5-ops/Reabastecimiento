# Migración del histórico: Operaciones y Ofertas

Fecha: 26 nov 2026. Prioridad P1: sin esto los comerciales ven las pantallas vacías.

Libro de origen: «26 CC Comerciales Compra».

## 0. Respuestas a tus dudas

1. **Reescribir `kind=offers`:** sí. Nadie usa `supplier_offers` cargado desde BD OP: los Catálogos salen de los archivos que importan los comerciales, y `commercial_status`/`priority` del catálogo ya son de solo lectura. Antes, cuenta si una carga anterior dejó catálogos sin líneas creados desde BD OP y bórralos.
2. **`created_by` sin usuario:** no relajes el NOT NULL. Queda el admin que importa, y el `comercial` también ve lo que lleva su nombre en `comercial` (detalle en §3).
3. **Merc Nacionalizada y Consignación:** a `plaza` por ahora, con la categoría original en `notes` (§2.4). Si Compras decide otra cosa, se corrige con un update.
4. **Tabla nombre → usuario:** sácala de `users` y mándanosla con los nombres que no encuentres (§3).

Sobre los conteos: `operations` e `importers` **no se llenan solos desde la app**. La app solo crea operaciones nuevas al aprobar una Oferta. El histórico se carga con `POST /admin/import/{importers|operations|credits}` desde el libro (§1). Si no tienes el archivo, pídenoslo y te mandamos el .xlsx exportado. Ojo: la tabla `offers` (existencias de tienda) no tiene que ver con las Ofertas, que viven en `supplier_quotes`.

## 1. Operaciones: el servidor no tiene ninguna

`GET /api/v1/operations` responde `totalItems: 0` en producción, así que el histórico no está cargado.

Corre `POST /api/v1/admin/import/{kind}` en este orden, primero con `dry_run=true`:

| `kind` | Pestañas |
|---|---|
| `importers` | BD Imp |
| `operations` | BD 26 M.I, BD 25 M.I, BD 24 M.I, BD C.Plaza, BD C.MPM/TCP, BD C.ENac |
| `credits` | BD Créditos a favor |

Mándanos el informe del `dry_run` de cada pestaña antes de la carga real: cabeceras sin asignar (`unmapped`) y filas rechazadas con su motivo.

## 2. Ofertas: BD OP va a `supplier_quotes`, no a los catálogos

Tu `kind=offers` carga BD OP en `supplier_offers` (catálogos) con `commercial_status` y `priority`. Eso era el diseño anterior. Desde el rediseño, cada fila de BD OP es una **Oferta** (`/supplier-quotes`), con su estado de revisión IC → M/E. Por eso la pantalla Ofertas sale vacía.

- Si ya corriste `kind=offers`, revisa si quedaron catálogos sin líneas creados desde BD OP y bórralos, porque ensucian «Catálogos de proveedores».
- Cambia el importador para que cree Ofertas. Son ~530 filas, que quedan en ~380 Ofertas tras juntar las de continuación (§2.2).

### 2.1 Columnas

| Columna de BD OP | Campo de `supplier_quotes` | Nota |
|---|---|---|
| A · ID | `supplier_id` | Es el **código del proveedor** (EE16, EM09…), no el de la oferta. Se enlaza por `suppliers.code`. |
| B · Proveedor | — | Solo para el informe si el ID no aparece. |
| C · Principales Items | `merchandise` | |
| D · Fecha de Presentación | `received_date` | Formato **AA/MM/DD** (`26/01/05` = 5 ene 2026). |
| E · Categoría | `flow_type` | Ver §2.4. |
| F · Link | `legacy_code` + `document_url` | El texto (`O331`, `O14 ACEITE`) es el número que usan ellos; el enlace de la celda es el documento. |
| G · Comercial | `comercial` y propietario (§3) | Aida, Julio, Mercedes, Claudia, Ifrain, Carlos. |
| H · Oferta/Pedido IC | `analysis_url` | Enlace de la celda si lo tiene; si es solo un nombre de archivo, a `notes`. |
| I · Observaciones | `notes` | |
| J · ESTADO | `status` | Ver §2.3. |
| K · Prioridad CC / N · Prioridad ELY | `priority` | Prioridad CC; si está vacía, Prioridad ELY. |
| L · Notas CC, M · Notas IC, O · Notas ELY | `notes` y `status_reason` | Ver §2.3. |

Hace falta una columna nueva: **`supplier_quotes.legacy_code`** (texto, se puede filtrar y buscar). El `code` (`{proveedor}-O{AA}{NN}`) lo sigue generando el servidor, numerando por `received_date`. El `legacy_code` es para que los comerciales encuentren «la O331».

### 2.2 Filas de continuación

Una oferta con varios documentos ocupa varias filas seguidas. Las de continuación traen **A, B, E y G vacías**: solo la fecha, el Link (`O9 ARROZ`, `O14 CELORRIO 800`…) y a veces el estado. Por ejemplo, las filas 7 a 10 (`O14 ACEITE` … `O14 MIX CÁRNICO`).

- No las importes como Ofertas sueltas: pertenecen a la Oferta de la fila anterior con ID.
- Sus documentos se añaden a esa Oferta. Si `document_url` admite uno solo, lista los demás en `notes` con su texto y su enlace.
- Si el estado de la continuación difiere del de la fila principal, gana el de la principal; deja el otro anotado en `notes`.

Si una fila trae Proveedor pero **no ID** (p. ej. «Kinet Commerce»), no se puede enlazar. Recházala y mándanos la lista para darle código a ese proveedor.

### 2.3 Estados

| ESTADO en la hoja | `status` | `status_reason` |
|---|---|---|
| APROBADO | `aprobado` | — |
| PENDIENTE PROPUESTA COMERCIAL | `pendiente_propuesta_comercial` | — |
| PENDIENTE IC | `pendiente_ic` | — |
| PENDIENTE M/E | `pendiente_me` | — |
| RECHAZADO IC | `rechazado_ic` | Notas IC (si está vacía: Observaciones) |
| RECHAZADO M/E | `rechazado_me` | Notas ELY (si está vacía: Observaciones) |
| CONCURRENCIA | `concurrencia` | Observaciones |
| NO PRIORIDAD | `no_prioridad` | Observaciones |
| DESESTIMADO | `desestimado` | Observaciones; si no hay: «Desestimada en la hoja» |
| (vacío) | `en_proceso` | — |

Reglas al importar:
- Sin transiciones ni sus efectos. Una Oferta `aprobado` **no crea operación** ni desestima las otras del pedido: las operaciones vienen de las pestañas M.I/Plaza/MPM/ENac (§1).
- `operation_id` queda vacío. Si puedes enlazarla con seguridad (mismo proveedor y número), mejor; si no, se deja así.
- `valid_until` puede ir vacío en las importadas: la hoja no tiene vigencia.
- Una sola entrada de historial: `from = null`, `to = <estado>`, `reason = "Importada de BD OP (fila N)"`.
- Sin líneas.

### 2.4 Categoría → `flow_type`

| Categoría | `flow_type` |
|---|---|
| Importación | `importacion` |
| DAP | `importacion` (en REAB es «Importación / DAP») |
| Venta Plaza | `plaza` |
| Producción Nac | `nacional` |
| Merc Nacionalizada | `plaza` (**por confirmar** con Compras) |
| Consignación | `plaza` (**por confirmar** con Compras) |
| (vacío) | el de la fila principal o, si no, según el tipo del proveedor |

Guarda también la categoría original en `notes` («Categoría en la hoja: …») para no perder el dato mientras se confirman las dos dudosas.

## 3. Propietario de lo migrado

El `comercial` solo ve las Ofertas y operaciones que creó él (`created_by`). Si todo lo migrado queda a nombre del admin que corre la importación, **cada comercial verá su histórico vacío**.

**Decisión (respuesta a tu duda):** no relajes el NOT NULL. Lo migrado queda con `created_by` = el admin que importa, que es lo que pasó de verdad. La visibilidad del `comercial` se amplía en Ofertas (`/supplier-quotes`), Operaciones (`/operations`) y lo que cuelga de ellas (contenedores, cuotas, incidencias, historial): ve un registro si `created_by` es él **o** si `comercial` coincide con su nombre. Es el mismo criterio que ya usan la Agenda y los resúmenes, y cubre también las reasignaciones futuras.

Para eso el `comercial` de lo migrado tiene que escribirse igual que el nombre del usuario. Saca de `users` la tabla nombre de la hoja → nombre del usuario. Los valores de la hoja son Aida, Julio, Mercedes, Claudia, Ifrain y «Carlos » (con espacio al final: recórtalo). Mándanos la tabla y los nombres que no encuentres.

## 4. Qué necesitamos de vuelta

1. Informe del `dry_run` de cada `kind`.
2. Confirmación de que BD OP se carga en `supplier_quotes`, y si quedaron catálogos sin líneas de una carga anterior.
3. Tabla comercial → usuario.
4. Lista de filas rechazadas (proveedor sin código, fechas ilegibles…).
