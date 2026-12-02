# Cabeceras reales del libro (migración)

Libro `1EJmFVYSQ3eFvuHkFF22IgNBZHzYG3q0y45jmEHRzC0g`. Leídas de la fila de títulos de cada pestaña (la fila 1; en BD OP, BD Imp, BD C.Prov, BD C.MPM/TCP y BD Créditos hay filas congeladas extra, pero los títulos están en la 1).

## Trampas generales (importante para el importador)
- **Nombre de pestaña:** ` BD 26 M.I` empieza con un **espacio**.
- **Cabeceras con espacios al final o al inicio:** `Estado Operación `, ` Devolución Cont Transp`, `Fecha recibido almacen Inventario `, `Fecha Facturado Versat `, `Total Gral `, `26  Imp E `. Recortar (`trim`) antes de mapear.
- **Cabeceras repetidas:** `Monto`/`Moneda` aparecen 3 veces (una por cada pago). Mapear por posición, tras `Fecha 1er/2do/3er Pago`.
- **Fechas:** `aa/mm/dd` (`26/01/05` = 2026-01-05) en casi todo; `BD 24 M.I` usa `dd/mm/aaaa` (`15/04/2024`).
- **Números** con tres formatos mezclados: `8,395.83` (coma de miles), `16643,90` (coma decimal) y `82.673,72` (europeo). Hay que detectar el formato por valor.
- **Vacíos:** `-` y `X` aparecen en las liberaciones de documentos (`-` = no aplica, `X` = hecho).
- **ID del proveedor/operación:** formato `EE97-2601`, `EE69-CP2601`, `MPM18-CP26001`, `EM06-2601`. El sufijo (`-26..`, `-CP26..`) distingue año y tipo.

## BD OP (ofertas)
`(A vacía)` · Proveedor · Principales Items · Fecha de Presentación · Categoría · Link · Comercial · Oferta/Pedido IC · Observaciones · ESTADO · Prioridad CC · Notas CC · Notas IC · Prioridad ELY · Notas ELY
La columna A (ID de oferta, p. ej. `EE16`) **no tiene título**.

## BD C.Prov (proveedores)
ID · ACTIVO / DESACTIVADO · Proveedor · Tipo Proveedor · Tipo Comercialización · País · Comercial · Contacto 1..5 (cada uno con Cargo y Teléfono) · Dirección · Categoria · Productos Global · Productos Específicos · Notas · Total Gral · 26 T. Operac · 25 T.Operac · 24  T.Operac · Fecha Ult. Operacion

## BD 26 M.I (operaciones importación 2026)
ID · Empresa · Proveedor · Mercancía · Origen · Fecha 1er Pago · Monto · Moneda · Fecha 2do Pago · Monto · Moneda · Fecha 3er Pago · Monto · Moneda · Condiciones Pago · Fecha Estimada Salida (ETS) · Fecha Estimada Arribo (ETA) · % Pago Ejecutado Proveedor · Importadora · Fecha presentado a Jurídico · Fecha de firma por Jurídico · Pago Importadora · Pago MLC · Pago Imp USD · Pago Imp CUP · No. BL/Contenedor · Comercial · Estado Operación · Entrega Docs Eko · Liberación Salud · Liberación Veterinaria · Liberación Fitosanitaria · Fecha de Recibido · Almacén · Transportista · Devolución Cont Transp · Fecha recibido almacen Inventario · Notas INV · Fecha Facturado TKC · Notas Facturación · Fecha Facturado Versat · Tiempo (Recibido - Fecha Pago) · Tiempo de Tránsito · Tiempo (Fecha Pago - ETA) · Tiempo (Recibido - ETA)
Las 4 últimas son calculadas: no migrar.

## BD 25 M.I
Igual que BD 26 pero **sin** Empresa, Montos/Monedas de pago, Pago MLC/USD/CUP. Columnas: ID · Proveedor · Mercancía · Origen · Fecha 1er/2do/3er Pago · Condiciones Pago · ETS · ETA · % Pago Ejecutado Proveedor · Importadora · Fecha presentado a Jurídico · Fecha de firma por Jurídico · Pago Importadora · No. BL/Contenedor · Comercial · Estado Operación · Entrega Docs Eko · Liberación Salud/Veterinaria/Fitosanitaria · Fecha de Recibido · Almacén · Transportista · Devolución Cont Transp · Fecha recibido almacen Inventario · Notas INV · Fecha Facturado TKC · Notas Facturación · Fecha Facturado Versat · 3 columnas de tiempo (calculadas).

## BD 24 M.I (solo 12 columnas útiles; sin ID)
Proveedor · Importadora · Comercial · Mercancía · Origen de la Mercancía (País) · Fecha  Arribo (ETA) · % Pago Ejecutado Proveedor · Transportista · Fecha Entrada Almacén · No. Contenedor · Fecha Entrega Documentos a Economía · Observaciones
`Fecha Entrada Almacén` viene como texto: `Entrada al almacen (30.04.2024)`. Extraer la fecha.

## BD C.Plaza
ID · Empresa · Proveedor · Mercancía · Origen · Tipo Comercialización · Fecha 1er Pago · Monto · Moneda · Fecha 2do Pago · Monto · Moneda · Fecha 3er Pago · Monto · Moneda · % Pago Ejecutado Proveedor · Importadora · Fecha presentado a Jurídico · Fecha firma Jurídico · Pago Importadora · Pago Imp MLC · Pago Imp USD · Pago Imp CUP · No. BL/Contenedor · Comercial · Estado de Operación · Entrega Docs Eko · Liberación Salud · Liberación Veterinaria · Liberación Fitosanitaria · Fecha de Recibido · Almacén · Transportista · Devolución Cont Transp · Fecha Carga · Fecha recibido almacen Inventario · Notas INV · Fecha Facturado TKC · Notas Facturación · Fecha Entrega Documentos a Economía · Fecha Facturado Versat · ID2
`ID2` = `CP`.

## BD C.MPM/TCP
Mismo bloque inicial que BD 26 (ID … Fecha de Recibido · Almacén · Transportista · Devolución Cont Transp), más: Doc. Gestión · Monto Pagado · Moneda · Forma Pago · Pago Proveedor · Fecha Pago · Entrada Almacén · Observaciones · Fecha recibido almacén Inventario · Fecha Facturado TKC · Fecha Facturado Versat
Los IDs `MPM..-CP26..` son compras con pago directo (la mayoría de las columnas de logística de importación están vacías).

## BD C.ENac
Mismo bloque inicial que BD 26 (hasta Devolución Cont Transp), más: No. Oferta · Emisión oferta · Pago proveedor · Monto Pagado · Moneda · No. Fact · Recibido · Entrega economía · Estado de la operación · Observaciones · Fecha recibido almacen Inventario · Fecha Facturado TKC · Fecha Facturado Versat
`Monto Pagado` puede venir en formato europeo (`82.673,72`).

## BD Imp (importadoras)
No. · Nombre de la Importadora · Dirección · Contacto 1..6 (con Cargo y Teléfono cada uno) · Ctto E · Ctto S · 26  Imp E · 26 DAP E · 26  Imp S · 26 DAP S · Total Gral · 26 T. Operac · 25 T.Operac · 24  T.Operac · T. Elineas · T. Sumi · T. Tete · Fecha Ult. Operacion
Las columnas desde `26 Imp E` hasta `T. Tete` son totales calculados: no migrar. Algunos nombres de contacto vienen con espacios.

## BD Créditos a favor
ID · Proveedor · Tipo Comercialización · Comercial · Doc de referencia · Monto · Moneda · Concepto · Estado · Doc liquida · Observaciones
`Monto` trae símbolo (`$16,452.50`).
