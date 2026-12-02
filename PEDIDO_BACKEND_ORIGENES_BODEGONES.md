# Pedido al backend — Orígenes de producto para 1201, 1882 y 1883

## Problema
`GET /bodegon-product-origin?bodegon_id=<id>` devuelve **0 registros** para 1201 (comprobado el 2026-11-05: `totalItems: 0`) y, según lo que se ve en pantalla, también para 1882 y 1883. Solo 1053 tiene datos.

Consecuencia en Propuesta Bodegones: en esos bodegones todos los productos salen «Sin origen» (más el externo SM23M, que sale de las facturas externas) y no se puede filtrar por almacén de origen ni usar «Exist. Origen».

## Qué se pide
1. Cargar en `/bodegon-product-origin` los orígenes de **1201, 1882 y 1883** con el mismo formato que 1053:
   `{ bodegon_id, product_code, origin_store_id, origin_type }` (`origin_type = "warehouse"` cuando el origen es un almacén).
2. Confirmar si **1053 es el único** con datos cargados y de dónde salió esa carga, para repetirla con los otros tres. Si es una tabla que se mantiene a mano o por importación, indicar cómo cargarla (bulk `POST /bodegon-product-origin`).

## Mejora opcional (acelera la carga)
Devolver en cada registro la **existencia del almacén de origen** (`origin_stock`). Hoy el front descarga el catálogo completo de cada origen (~42 páginas por almacén) solo para leer ese dato.
