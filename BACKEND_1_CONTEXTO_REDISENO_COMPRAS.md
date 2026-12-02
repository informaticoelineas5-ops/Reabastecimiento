# REAB · Rediseño del flujo de compras: contexto

> Documento 1 de 2. Léelo antes de `BACKEND_2_CAMBIOS_REDISENO_COMPRAS.md`, donde están los cambios concretos (campos, endpoints, reglas).
> Fecha: 25‑nov‑2026. Origen: mesa de trabajo con el departamento comercial de compras (noviembre 2026), validada por el responsable del front.

## Qué es REAB y quién lo usa

REAB es la web de reabastecimiento de Mercado Elíneas. Calcula qué hay que reponer, arma pedidos a proveedores y sigue las operaciones de compra hasta que la mercancía entra en almacén.

| Rol en la API | Quién es | Qué hace en compras |
|---|---|---|
| `comercial` | Comerciales de compra | Arman pedidos, registran ofertas y llevan las operaciones |
| `analista` | Inteligencia Comercial (IC) | Revisa y aprueba o rechaza las ofertas en su paso |
| `revisor` | Dirección, «M/E» (dos personas) | Aprobación final de las ofertas |
| `admin` | Administración del sistema | Puede todo; corrige con motivo |

## Por qué cambia

En la reunión con los comerciales salió que REAB llamaba a las cosas con nombres equivocados y que la revisión estaba en el sitio incorrecto:

- Lo que REAB llamaba **«Oferta»** (`/supplier-offers`) es en realidad el **catálogo o lista de precios** del proveedor.
- La **verdadera Oferta** es lo que REAB llamaba **«Confirmación del proveedor»**: la respuesta del proveedor a un pedido, con cantidades y precios definitivos.
- La revisión de IC y M/E no se hace sobre el pedido, sino **sobre la Oferta**. Los estados `PENDIENTE IC`, `PENDIENTE M/E`, `RECHAZADO IC`, `RECHAZADO M/E`… son estados de la Oferta. Hoy están mal colocados, en `supplier_offers.commercial_status`.
- La **operación nace cuando se aprueba la Oferta**. Hoy se crea a mano.
- Una operación puede traer **varios contenedores**, cada uno con sus propios datos.

## Glosario: antes → ahora

| Nombre en pantalla antes | Nombre en pantalla ahora | Recurso de la API |
|---|---|---|
| Oferta | **Catálogo del proveedor** | `/supplier-offers` (no cambia la ruta) |
| Confirmación del proveedor | **Oferta** | **`/supplier-quotes`** (nuevo) |
| Pedido | Pedido (con menos estados) | `/purchase-orders` |
| Operación | Operación (nace de una Oferta aprobada) | `/operations` |
| — | **Contenedor** | `/operations/{id}/containers` (nuevo) |
| Propuesta | Propuesta de reposición (sin cambio) | `/replenishment-proposals` |

El nombre `/offers` no se usa para la Oferta nueva porque ya existe con otro significado (producto y proveedor, con existencias).

## El flujo nuevo

```
Reabastecimiento:  Propuesta de reposición → Pedido → Enviado al proveedor ─┐
Primera compra:    Catálogo del proveedor → Pedido → Enviado al proveedor  ─┼→ OFERTA → Pendiente IC → Pendiente M/E → Aprobada
Oferta directa:    (el proveedor manda una proforma sin pedido)            ─┘                                         │
                                                                                                                     ▼
                                                     OPERACIÓN (un proveedor) → pasos según el tipo → Recibido en almacén
                                                         └─ contenedores (solo importación): arribo, liberaciones, Mariel
```

## Reglas de negocio clave

1. Los productos de una Oferta **no se aceptan ni se rechazan uno a uno**. Solo se **compara** lo pedido con lo ofertado (cantidades, precios, ítems que faltan o sobran), como información.
2. Una Oferta puede venir **con pedido o sin él** (oferta directa). Un pedido puede recibir **varias Ofertas**, pero solo una se aprueba; las demás se desestiman solas.
3. La Oferta y la operación recorren **todos sus estados en orden**, sin saltarse ninguno. El que avanza es el **comercial**. IC y M/E solo aprueban o rechazan en su paso. Una Oferta rechazada vuelve al comercial, que la corrige y la reenvía.
4. Al aprobarse la Oferta, el servidor **crea la operación en la misma transacción**.
5. **Una operación tiene un único proveedor.** Un contenedor no mezcla proveedores.
6. Cada tipo de operación (`importacion`, `plaza`, `mipyme_tcp`, `nacional`) tiene **su propia lista de pasos**. DAP sigue los pasos de importación, como dice el protocolo del departamento.
7. En importación, del puerto en adelante (liberación, canal rojo, extracción, recepción) **cada contenedor avanza por su cuenta**. La operación muestra el estado del contenedor más atrasado.
8. Los plazos de Mariel (días para extraer y para devolver el contenedor) se cuentan **desde la llegada real**; la ETA solo es una guía. Los días dependen de la **naviera** y del **tipo de carga**. Por protocolo: seco 15/30, congelado 7/10.
9. Los cálculos pesados (comparaciones, plazos, semáforos, clasificaciones) **los hace el servidor**. El front solo filtra y ordena.
10. Los proveedores se **desactivan, nunca se borran**. Se clasifican por **tres criterios**: número de operaciones, volumen financiero e incidencias.

## Qué queda sustituido

- **`PEDIDO_BACKEND_FLUJO_PEDIDOS.md` (4‑nov)**: se cancela la parte de estados del pedido (`pagado`, tránsito y sus subetapas, `substage`) y de líneas (`acceptance_status`, `confirmed_qty`, `paid_qty`). Si ya está implementado, ver la sección 2 del documento 2.
- **Lista de estados de `CONTRATO_FRONT_OPERACIONES.md`**: la sustituye la lista por tipo de la sección 4 del documento 2. El resto de ese contrato (pagos, historial, resúmenes) sigue en pie.

## Cómo trabajaremos

El front empieza ya, con datos simulados donde falte el servidor (igual que se hizo con Operaciones), usando exactamente los nombres de campos del documento 2. Si en el backend algún nombre tiene que ser distinto, basta con decirlo y el front se adapta. Al terminar cada bloque, conviene actualizar la colección de Insomnia.
