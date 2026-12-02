# Pedido al backend: criterio del comercial en el pedido y bloque «ofertas anteriores»

**Para:** backend · **De:** frontend REAB · **Fecha:** 2026-11-16

## Contexto

Tras una revisión de la vista Propuesta y Pedido, el front ya muestra al analista el mismo análisis de índices que vio el comercial, y permite separar en el PDF los productos de ofertas anteriores. Hoy no hay dónde guardar dos datos, así que el front usa un parche provisional: el criterio viaja al final de `PurchaseOrder.notes` como un bloque `[[REAB:{…}]]` que la interfaz oculta, y la marca de «oferta anterior» se recuerda solo en el navegador de quien genera el PDF. Los dos puntos de abajo lo sustituyen por campos reales.

## 1. Configuración con la que el comercial armó el pedido — `PurchaseOrder`

**Contexto.** El analista necesita saber con qué criterio puso el comercial las cantidades.

**Pedido.** Aceptar y devolver en `POST/PATCH /purchase-orders` el campo `analysis_config`:

```json
{ "indices": ["prom_ventas_diario_top_max_2", "prom_ventas_diario_no_festivas"], "min_days": 30, "max_days": 90 }
```

- `indices`: claves de los índices de venta que tenía elegidos (las mismas de `SELECTABLE_INDICES`).
- `min_days` / `max_days`: cobertura mínima y máxima en días.
- Solo lectura después de crear el pedido (o con historial si cambia).

Cuando exista, el front lo enviará ahí y dejará de usar el bloque en `notes`.

## 2. Marcar los productos de la última oferta importada — `SupplierOfferItem`

**Contexto.** Al generar el PDF del pedido, los productos se separan en dos bloques: «De la última oferta» y «De ofertas anteriores» (se piden para que el proveedor los tenga en cuenta aunque hoy no los ofrezca). Al reimportar una oferta, los productos existentes se actualizan, se añaden los nuevos y **nunca se borra nada**, así que los de importaciones anteriores siguen ahí. El front no tiene forma de saber cuáles vinieron en el último archivo.

**Pedido.** Añadir a `SupplierOfferItem` el campo `in_latest_import: bool`, calculado por el servidor y de solo lectura:
- `true` si el producto vino en el **último archivo importado** de esa oferta;
- `false` si quedó de importaciones anteriores y el último archivo no lo trae.

Al importar: los productos que vienen en el archivo (nuevos o actualizados) pasan a `true`, y los que ya existían y no vienen pasan a `false`. Con esto el front clasifica cada línea solo, sin que nadie marque a mano.
