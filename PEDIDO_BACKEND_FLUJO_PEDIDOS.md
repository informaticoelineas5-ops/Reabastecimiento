# Pedido al backend: flujo de pedidos de compra (versión corregida)

Reemplaza la versión anterior de este documento. El orden cambia: **se paga antes del tránsito** y «Enviado» deja de ser un estado.
Comprobado contra la API v1.9.0: nada de esto existe aún.

```
borrador → Revisión → confirmado → pagado → en_transito → recibido      (cancelado desde cualquiera antes de recibido)
```
Desde `confirmado` en adelante el pedido lo gestiona el **comercial** (decisión del cliente).

## 1. Estados (`status`)
`borrador`, `pendiente_revision` (= Revisión), `confirmado`, `pagado`, `en_transito`, `recibido`, `parcialmente_recibido`, `cancelado`.

| Transición | Quién |
|---|---|
| `pendiente_revision → confirmado` | comercial, admin, supervisor |
| `confirmado → pagado` | comercial, admin, supervisor |
| `pagado → en_transito` | comercial, admin, supervisor |
| `en_transito → recibido` / `parcialmente_recibido` | comercial, admin, supervisor |
| cualquiera (salvo `recibido`) `→ cancelado` | como hoy |

- `enviado` deja de usarse. Los pedidos actuales son de prueba: se eliminan, no hace falta migrar.
- Añadir `pagado` y `en_transito` a los filtros `status` / `status_in` y al enum de la respuesta.
- Aprobar (`approval_status = approved`) **ya no cambia** el `status`: el pedido sigue en `pendiente_revision`.

## 2. Subetapas: campo `substage` (string, nullable) en el pedido
| `status` | Valores de `substage` |
|---|---|
| `pendiente_revision` | `enviado_proveedor` (o `null`) |
| `en_transito` | `salio_origen` → `en_camino` → `llego_destino` → `liberado_aduana` |
| resto | `null` |

- Revisión: las subetapas «IC», «Revisor» y «Aprobado» siguen saliendo de `approval_status` (sin cambios). Solo falta `enviado_proveedor`.
- `POST /purchase-orders/{id}/transition` acepta `substage` opcional (el front envía `{status: "en_transito", substage: "salio_origen"}`). Si no llega al entrar en `en_transito`, tomar `salio_origen`. Al salir del estado, `substage = null`.
- `PATCH /purchase-orders/{id}` acepta `substage` solo si es válido para el `status` actual (si no, 422). En `en_transito` solo avanza, no retrocede (admin sí puede).
- Registrar quién y cuándo en cada cambio de `substage`.
- Añadir filtro `substage` en `GET /purchase-orders`.

## 3. Campos nuevos en la línea (`/purchase-order-items`)
- `confirmed_qty`: número, nullable. Lo que confirma el proveedor (se importa de su Excel).
- `paid_qty`: número, nullable. Lo realmente pagado.

Aceptarlos en `POST` y `PATCH`; devolverlos en `GET`, `/purchase-orders/{id}/detail` y `/items`.

## 4. Permisos
«Propio» = `created_by` igual al usuario.

| Rol | Puede | Cuándo |
|---|---|---|
| comercial | `PATCH approval_status = pending_ic` («Enviar a IC») | pedido propio en `pendiente_revision` |
| comercial | `PATCH substage = enviado_proveedor` | propio, `approval_status = approved` |
| comercial | `PATCH` líneas (`confirmed_qty`, `acceptance_status`) y pedido (`confirmation_status`) | propio, `substage = enviado_proveedor` |
| comercial | `transition` a `confirmado`, `pagado`, `en_transito`, `recibido` / `parcialmente_recibido` | propio, en el estado anterior de la cadena |
| comercial | `PATCH` pedido: `paid_at`, `paid_by`, `payment_reference`, fechas clave, `comercial_notified`; líneas: `paid_qty` | propio, desde `approval_status = approved` |
| comercial | `PATCH substage` en `en_transito` | propio |
| analista, revisor | solo lectura | desde `confirmado` |
| analista, revisor | lo que ya tienen en Revisión (editar cantidades, pasar a revisor, aprobar) | sin cambios |
| admin, supervisor | todo | siempre |

El front exige `confirmation_status` que empiece por `reviewed` antes de pasar a `confirmado` (el admin puede saltarlo); no hace falta validarlo en el backend.

## 5. Dos confirmaciones
1. ¿`DELETE /purchase-orders/{id}` borra las líneas en cascada? (borrar líneas hoy es solo admin/supervisor).
2. ¿Qué `status` toma un pedido nuevo (suponemos `borrador`) y `created_by` sale del token?
