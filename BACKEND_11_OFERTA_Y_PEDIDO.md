# Reabastecimiento: dos ajustes en Ofertas y Pedidos

**Para:** backend de REAB · **De:** frontend REAB · **Fecha:** 4 de diciembre de 2026

## 1. La Oferta pasa de «En proceso» directamente a «Pendiente IC»

En la mesa de trabajo con los comerciales se acordó este camino: **En proceso → Pendiente IC → Pendiente M/E → Aprobado / Rechazado**. El paso intermedio `pendiente_propuesta_comercial` (BACKEND_2, tabla de transiciones) sobra: obliga al comercial a pulsar dos botones para enviar a IC.

Pedimos a `POST /supplier-quotes/{id}/transition`:

| Desde | Hacia | Rol | Motivo |
|---|---|---|---|
| `en_proceso` | `pendiente_ic` | comercial | no |

- Se mantiene `pendiente_propuesta_comercial` → `pendiente_ic` para las ofertas migradas que están en ese estado.
- La transición `en_proceso` → `pendiente_propuesta_comercial` puede quitarse; la web ya no la ofrece.
- El resto de reglas sigue igual: al menos una línea para pasar a `pendiente_ic`, y las líneas quedan bloqueadas desde ahí.

**Mientras tanto,** si el servidor responde 409 `INVALID_TRANSITION` al salto directo, la web hace los dos pasos seguidos. En el historial aparecerán los dos registros hasta que esto esté publicado.

## 2. Todo pedido debe guardar `supplier_id`

El pedido `#40E28B`, armado desde el catálogo «Oferta TEST – Julio 2026», tiene `supplier_name` pero `supplier_id = null`. Al registrar su oferta, `POST /supplier-quotes` responde 422 (`supplier_id: expected string, received null`).

La web ya permite elegir el proveedor a mano en ese caso, pero el origen debe arreglarse en el servidor:

- Al crear un pedido desde un catálogo (`supplier_offer`), copiar el `supplier_id` del catálogo.
- `POST /purchase-orders` y `PUT /purchase-orders/{id}` deben exigir `supplier_id` (422 si falta).
- Revisar los pedidos existentes con `supplier_id` nulo y vincularlos por el catálogo de origen o por el nombre del proveedor. Los que no se puedan vincular, avisarnos con su id.
