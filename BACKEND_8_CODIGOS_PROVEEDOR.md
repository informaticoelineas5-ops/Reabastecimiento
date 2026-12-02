# Migración: registros enlazados al proveedor equivocado

Fecha: 27 nov 2026. **Prioridad P0**: hay que corregirlo antes de que los comerciales empiecen a usar las Ofertas y Operaciones migradas.

## Qué pasa

En la base, el código **EE118** es «Belray España S.A.» (dado de alta el 21/06/2026, de la carga anterior). En BD C.Prov, **EE118 es «ELECTRONIC COMMERCE INTERNATIONAL»** y Belray es **EE137**.

La migración enlazó por código, así que lo de ELECTRONIC COMMERCE quedó a nombre de Belray. Ejemplo: la Oferta `legacy_code = O205` (`EE118-O2603`) tiene `supplier_name = "Belray España S.A."`, y en la hoja es de ELECTRONIC COMMERCE INTERNATIONAL.

`/suppliers/code-conflicts` sale vacío porque ningún código está repetido: el problema es que **el mismo código es otra empresa** en la base y en la hoja. Seguramente el `mode=sync` del paso 0 marcó esas filas como conflicto («code de OTRO proveedor») y no las tocó.

## Qué necesitamos

### 1. Lista de discrepancias (antes de cambiar nada)

Para cada uno de los 258 códigos de BD C.Prov, compara el nombre de la hoja con el del proveedor que tiene ese código en la base (sin mayúsculas, tildes ni espacios sobrantes). Mándanos:

| Código | Nombre en la hoja | Nombre en la base | Registros migrados enlazados (ofertas / operaciones / créditos) |
|---|---|---|---|

Añade también:
- Los proveedores de la base cuyo **nombre** aparece en la hoja con **otro código** (Belray: base EE118, hoja EE137).
- Los proveedores de la base que no están en la hoja.

### 2. Regla para corregir

**BD C.Prov manda en los códigos**: es el libro con el que trabaja Compras.

- Se cambia el **`code`**, nunca el `id`. Así los pedidos, catálogos y emparejados que ya existen en REAB siguen apuntando al mismo proveedor.
- Para cada discrepancia:
  1. El proveedor de la base que está en la hoja con otro código (Belray) pasa a su código de la hoja (EE137).
  2. El código libre (EE118) se le asigna a la empresa que lo tiene en la hoja (ELECTRONIC COMMERCE INTERNATIONAL). Si ya existe en la base con otro código, se le cambia; si no existe, se crea con los datos de BD C.Prov.
  3. Si un proveedor de la base no está en la hoja y su código lo usa otra empresa en la hoja, recibe un código provisional `SR…` y queda en la lista para Compras.
- Haz los cambios en una transacción, en un orden que no choque con la restricción única: primero mueve los códigos a valores temporales y después a los definitivos.
- Si dos proveedores de la base son **la misma empresa** (mismo nombre con códigos distintos), no los fusiones: avísanos y lo decide Compras.

### 3. Volver a enlazar lo migrado

Después de corregir los códigos, recalcula el `supplier_id` de **todo lo migrado** (Ofertas, Operaciones y créditos) desde su fila de origen, con la regla de BACKEND_7 §B: código antes del guion y, si no hay, el nombre.

Antes de guardar, comprueba que **el nombre del proveedor de la fila coincide** con el del proveedor enlazado. Cualquier fila que no coincida va al informe; no se enlaza a ciegas.

Si es más sencillo, borra lo migrado y vuelve a correr la migración completa (pasos 0 a 5) con los códigos ya corregidos. Lo creado a mano en REAB desde ayer no se toca.

Los `code` de las Ofertas y Operaciones ya generados (`EE118-O2603`) se mantienen: con los códigos corregidos, el prefijo coincide con el proveedor correcto.

### 3 bis. Alternativa: borrar los proveedores y volver a migrar todo

Se puede hacer, pero **solo si antes compruebas que nada creado en REAB depende de esos proveedores**. Cuenta, por proveedor, cuántos registros tienen en:

- `supplier_offers` (los 86 catálogos, con sus líneas y emparejados) y `offer_bodegones`
- `purchase_orders`
- `supplier_contacts` (historial de contactos)
- `supplier_variable_overrides`
- proveedores externos (`is_external = true`, Distribución Externos) y sus `external_invoices`

Si alguno tiene registros, **ese proveedor no se borra**: se le corrige el `code` según BD C.Prov (§2) y se conserva su `id`. Si se borrara, esos catálogos, pedidos y facturas quedarían huérfanos o se borrarían en cascada.

Además:
- **No borres los externos** (`is_external = true`), que no salen en BD C.Prov.
- Los datos de la base que **no están en la hoja** (email, moneda por defecto, plazo de entrega, mínimo y múltiplo de compra…) se perderían con los que se borren. Mándanos antes la lista de proveedores con esos campos rellenos.

En resumen:
- Proveedores **sin** registros en REAB → se pueden borrar y volver a crear desde BD C.Prov.
- Proveedores **con** registros → corregir el código, no borrar.
- Lo migrado (Ofertas, Operaciones, créditos, importadoras, provisionales SR y PNoReg) se borra entero y se vuelve a correr la migración (pasos 0 a 5 de BACKEND_7) con los códigos ya bien.

### 4. Dos ajustes más en lo migrado

- **Vigencia de las Ofertas abiertas:**
  - Ahora `valid_until` = `received_date` en todas.
  - En las que siguen abiertas (`en_proceso`, `pendiente_propuesta_comercial`, `pendiente_ic`, `pendiente_me`, `concurrencia`), déjalo **vacío**. Si no, salen como vencidas y llenan la Agenda de avisos «oferta vencida».
  - En las cerradas puede quedarse como está.
- **Buscar por el número de la hoja:** `legacy_code` funciona con `?filter=legacy_code:O205`, pero no como filtro propio ni en `q`. Añádelo:
  - en `/supplier-quotes` y `/operations`, a los filtros (`legacy_code`, `legacy_code_like`) y a la búsqueda libre `q`;
  - en `/operations`, a `q` (ya lo tiene) y revisa que funcione.

### 5. Comprobación final que haremos

- `GET /suppliers?code=EE118` → ELECTRONIC COMMERCE INTERNATIONAL.
- `GET /suppliers?code=EE137` → Belray España S.A.
- `GET /supplier-quotes?legacy_code=O205` → 1 Oferta, proveedor ELECTRONIC COMMERCE INTERNATIONAL.
- La lista del punto 1 sin filas pendientes.
