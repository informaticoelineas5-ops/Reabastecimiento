# Contrato que el front ya consume: operaciones, cartera y semáforo de Mariel

**Para:** backend · **Complementa** `PEDIDO_BACKEND_PROCESO_COMERCIALES.md` (puntos 3, 4 y 6). Aquí está **exactamente** lo que las pantallas nuevas esperan, para que conectarlas sea solo publicar estos endpoints. Hoy, ante un 404, el front usa datos de ejemplo guardados en el navegador (`src/api/operationsDemo.js`); en cuanto el servidor responda, se conecta solo.

Convenciones: las que ya usa la API (`{ data, pagination }`, errores 422 por campo, `pageSize`, `sortBy`). Fechas `YYYY-MM-DD`.

## Endpoints

| Endpoint | Para qué | Respuesta |
| --- | --- | --- |
| `GET /operations?pageSize=500&sortBy=-eta` | Lista completa (el filtro y el orden los hace el cliente). Un comercial solo recibe las suyas | `{ data: [Operation], pagination: { total } }` |
| `GET /operations/{id}` | Detalle | `{ data: Operation }` |
| `PATCH /operations/{id}` | Cambiar estado, fechas, logística y documentos (campos planos). El servidor valida las transiciones de `status` | `{ data: Operation }` |
| `POST /operations/{id}/payments` | Registrar una cuota `{date, amount, currency, method, status}`; máximo 3; la suma no puede superar el total | `{ data: Operation }` (ya con `payments` y `paid_pct` actualizados) |
| `GET /operations/{id}/history` | Historial | `{ data: [{ who, when, field, from, to }] }` |
| `GET /reports/operations-summary?group_by=status\|comercial\|origin\|supplier\|importer\|month` | KPI de la pantalla de Operaciones | `{ rows: [{ key, label, operations, amount_by_currency, avg_days_in_transit, avg_days_payment_to_received, avg_days_eta_to_received }], totals: { operations, eta_overdue, port_overdue } }` |
| `GET /reports/suppliers-summary?group_by=comercial\|category\|type\|commercialization` | Pantalla «Cartera de proveedores» | `{ rows: [{ key, label, suppliers, active, operations }], totals: { suppliers, active, operations } }` |

No se usa todavía `POST /operations` (crear): las operaciones llegarán de la migración y de los pedidos pagados.

## Campos de `Operation` que lee el front

Los del punto 3 del pedido, más estos **que no estaban allí** y conviene confirmar:

- `supplier_name` (además de `supplier_id`), `currency` y `total_amount` (necesarios para `paid_pct`), `paid_amount` (solo lectura).
- Documentos como **campos planos** con valores `pendiente | ok | no_aplica`: `docs_delivered_economia`, `health_release` (INHEM), `veterinary_release`, `phytosanitary_release` y **dos nuevos**: `onure_release`, `ozone_release`.
- `cargo_type`: `seco | congelado` (editable).

**Calculados por el servidor, solo lectura** (el front no recalcula nada): `paid_pct`, `days_payment_to_received`, `days_in_transit`, `days_eta_to_received`, `days_since_arrival`, `eta_overdue` (bool), `port_alert` (`ok | warning | overdue_extraction | overdue_return`).

Estados de `status` que ofrece el front (texto exacto): Oferta en Proceso, Negociación proveedor, Primer pago proveedor, Producción, Booking, X salida barco, Tránsito, Def Importadora, Contratación Importadora, Pago Importadora, Liberación Importadora, Canal Rojo, Extracción, Recibido almacén, Desestimada, Pospuesta; y de plaza: X Cargar, X Confirmación Recogida, X Confirmación Entrega, Cargado, Parcial.
