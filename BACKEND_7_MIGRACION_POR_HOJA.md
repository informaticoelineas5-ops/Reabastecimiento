# Migración del libro «26 CC Comerciales Compra»: qué entra y qué no, hoja por hoja

Fecha: 26 nov 2026. Sustituye a BACKEND_6, salvo su §3 (visibilidad del comercial), que sigue valiendo.

Revisado **fila por fila** sobre el .xlsx exportado ese mismo día (el mismo que tienes tú). Los números de fila son los del Excel.

---

## A. Reglas generales (todas las pestañas)

1. **Pestañas:** pasa siempre `sheets` con la lista exacta. Compara los nombres recortando espacios e ignorando `/`: en el .xlsx son « BD 26 M.I» y «BD C.MPMTCP».
2. **Filas vacías:** si no tienen ID, ni Proveedor, ni Mercancía/Items, se saltan **en silencio** (son filas con fórmulas). No van al informe como error.
3. **`-` es vacío** en cualquier celda (Importadora, Moneda, Monto, Pago Imp…).
4. **Fechas:** casi todas son fechas reales de Excel. Hay texto en dos sitios (C.Plaza «Fecha Carga» y 24 M.I «Fecha Entrega Documentos a Economía», detallados abajo). Formatos de texto aceptados:
   - `AA/MM/DD` (`26/07/02` = 2 jul 2026);
   - `dd/mm/aaaa`;
   - `dd.mm.aaaa`.

   Si una fecha no se puede leer, el campo queda vacío, el texto original va a `notes` y sale un aviso. La fila nunca se rechaza por esto.
5. **Importes en texto:** probé esta regla con **todos** los importes escritos como texto del libro (55) y los lee bien:
   - Quitar espacios y `$`, y los separadores sueltos al final (`1.462.600.`).
   - Si el último `.` o `,` va seguido de 1 o 2 cifras, es el decimal; los demás separadores son de miles.
   - Ejemplos: `16.538,52` → 16538.52 · `570.100.00` → 570100.00 · `22, 600.20` → 22600.20 · `120 000` → 120000 · `$20 800` → 20800.
6. **Números que son códigos** (No. Fact, teléfonos): se guardan como texto, sin el `.0` que añade Excel (`61000006.0` → `61000006`).
7. **Columnas calculadas** (% Pago Ejecutado, Tiempo …, totales de BD Imp y BD C.Prov): **no se importan**.
8. **Sin transiciones ni efectos:** el estado se escribe directamente y queda una sola entrada de historial («Importada de <pestaña>, fila N»). No se crean operaciones al importar Ofertas aprobadas ni se desestiman otras.
9. **Validación de Datos:** la importación no valida contra `/nomenclators`. Comprobé que almacenes (Thaba, Latino, Hacendado), transportistas, monedas e importadoras de la hoja ya están en las listas o en BD Imp. Al terminar, vuelve a correr el paso 3 de la carga inicial de BACKEND_4 §6 de todos modos.

## B. Proveedor de cada fila

1. Si el ID empieza por un código de proveedor, se usa ese código: es lo que va **antes del primer guion** (`EE97-2601` → EE97).
2. Si el ID está vacío, es `#N/A`, empieza por guion (`-2654`) o no es un código (`SUCHEL`, ``` `` ``` en BD OP), se busca por **nombre**, sin distinguir mayúsculas, tildes ni espacios sobrantes.
3. `PNoReg` (C.MPM/TCP, 4 filas) → proveedor genérico **`PNoReg` «Proveedor no registrado»**, igual que ya existe CE001 «Compra Eventual». El nombre real de la fila (Kenti, Almilog22, «-») va a `notes`.
4. **Si no se encuentra, no se rechaza:** se crea un **proveedor provisional**.
   - Código `SR001`, `SR002`… («sin registrar»).
   - `is_active = false`, salvo que tenga alguna Oferta aprobada o pendiente, o alguna operación.
   - `comercial` = el de la fila.
   - `notes` = «Creado por la migración (<pestaña>, fila N). Falta darle su código real».
   - Así no se pierde historial, y Compras le cambia el código después.

   Afectados:

| Pestaña | Proveedores |
|---|---|
| 24 M.I | Raio (fila 5), Emfiza Trading S.L. (filas 15, 19, 31, 35, 38), Unafide (18) |
| 26 M.I | Alprime Logistics Inc (55) |
| C.ENac | Mediatex (54) |
| Créditos | CITRICOS CARIBE (17) |
| BD OP | ~40 nombres en 61 filas (§3.3) |

Nota: en BD C.Prov «Heider TCP» está dos veces (MPM31 y TCP13). En las operaciones siempre viene con código, así que no hay ambigüedad.

## C. Comercial y propietario

- `created_by` = el admin que importa. No se relaja el NOT NULL.
- **`comercial`** se rellena así:
  1. La columna Comercial de la fila, recortada («Carlos »).
  2. Si está vacía, el **Comercial del proveedor en BD C.Prov (columna G)**. Con eso:
     - **C.MPM/TCP** → Gabriela (MPM, TCP y CE001 son suyos; MPM21, MPM37, MPM52 y MPM60 son de Claudia y MPM38 de Julio).
     - **C.ENac** → Ifrain (salvo EM09 y EM16 de Evelio, EN01 y EN24 de Julio, EN21 de Aida).
     - Las ofertas de BD OP sin comercial quedan con el de su proveedor.
  3. Si tampoco hay, queda vacío (solo EE131 Farmacia Rosa no tiene comercial).
- El comercial ve lo suyo por `created_by` **o** `comercial` = su nombre (BACKEND_6 §3).
- Nombres que aparecen (tabla nombre → usuario): **Aida, Julio, Mercedes, Claudia, Ifrain, Carlos, Evelio, Gabriela**.

---

## Orden de ejecución

| Paso | Qué | Pestaña |
|---|---|---|
| 0 | Proveedores: `POST /suppliers/bulk?mode=sync`, primero `dry_run=true`. Después, los provisionales (§B.4) y `PNoReg`. | BD C.Prov |
| 1 | Importadoras | BD Imp |
| 2 | Operaciones | BD 24 M.I, BD 25 M.I, BD 26 M.I, BD C.Plaza, BD C.MPM/TCP, BD C.ENac |
| 3 | Ofertas | BD OP |
| 4 | Créditos a favor | BD Créditos a favor |
| 5 | Re-sembrar Validación de Datos | — |

**Pestañas que no se importan:** Notas, V.Datos, Protocolo, Sync API, PA, PD, Prueba!lester y todas las **TD …** (tablas dinámicas).

---

## 0. BD C.Prov → proveedores (258 con código; la base tiene 249)

`mode=sync`: crea los que faltan y, en los existentes, solo completa campos vacíos.

| Columna | Campo |
|---|---|
| ID | `code` |
| ACTIVO / DESACTIVADO | `is_active`, solo al **crear** (no reactivar ni desactivar los que ya existen) |
| Proveedor | `name` |
| Tipo Proveedor | `supplier_type` («-» → vacío) |
| Tipo Comercialización | `comercializacion_types` (separado por comas) |
| País | `country` |
| Comercial | `comercial` |
| Contacto / Cargo / Teléfono 1–5 | contactos; teléfonos como texto (vienen como número o como «1786 6367035») |
| Dirección | `address` |
| Categoria | — **no**: la clasificación A–D la calcula el servidor |
| Productos Global / Específicos | `productos_global` / `productos_especificos` (listas separadas por comas) |
| Notas | `notes` |
| Total Gral … Fecha Ult. Operacion | **no** |

Filas sin ID (unas 977, todas vacías con ACTIVO = FALSE): se saltan.

## 1. BD Imp → importadoras (55, todas)

| Columna | Campo |
|---|---|
| Nombre de la Importadora | `name` (clave) |
| Dirección | `address` |
| Contacto / Cargo / Teléfono 1–6 | `contacts`, solo los que tengan nombre. Teléfonos como texto: dos traen dos números («53717759/ 58369311»), se dejan tal cual. |
| Ctto E / Ctto S | `contract_e` / `contract_s`: Sí → true, No → false |
| No., 26 Imp E … Fecha Ult. Operacion | **no** |

---

## 2. Operaciones

Comunes:
- `legacy_code` = ID de la hoja (vacío en 24 M.I).
- `importer_id` por nombre en BD Imp. Todas las de la hoja existen; `-` → vacío.
- **Contenedores (solo importación):**
  - «No. BL/Contenedor» trae **un solo número por celda** (lo comprobé) → una fila en `operation_containers`.
  - Ese contenedor lleva:
    - `received_date` = Fecha de Recibido;
    - `return_date` = Devolución Cont Transp;
    - las liberaciones: `X` → ok, `-` → no_aplica, vacío → pendiente.
  - **Al crearlos en la importación no se recalcula el `status` de la operación.** La hoja no tiene las fechas de puerto, y el recálculo bajaría a «Tránsito» operaciones ya recibidas.

### 2.1 BD 26 M.I — 106 filas — `importacion`

| Columna | Campo | Lo que hay |
|---|---|---|
| ID | `legacy_code` + proveedor | 106 IDs únicos; 1 sin código (`-2654` Alprime → provisional) |
| Empresa | `company` | ELINEAS 94, SUMI 12 |
| Mercancía, Origen | `merchandise`, `origin_country` | |
| Fecha / Monto / Moneda, pagos 1–3 | `payments` 1–3 | 83 / 46 / 3 cuotas; 10 importes en texto (regla A.5) |
| Condiciones Pago | `payment_terms` | 18 textos distintos |
| ETS / ETA | `ets` / `eta` | |
| Importadora | `importer_id` | 1 «-» |
| Jurídico (2 fechas) | `legal_submitted_date` / `legal_signed_date` | vacías en esta pestaña |
| Pago Importadora + Pago MLC / USD / CUP | `importer_payment` | Sí 60, No 44, **Parcial 2** |
| No. BL/Contenedor + Liberaciones + Devolución | contenedor | 78 contenedores |
| Comercial | `comercial` | Aida 54, Mercedes 28, Julio 12, Claudia 12 |
| Estado Operación | `status` | Recibido almacén 59, Tránsito 23, Liberación Importadora 7, Desestimada 5, Primer pago proveedor 4, Canal Rojo 2, Producción 2, X salida barco 2, Extracción 1, Booking 1. **Todos existen en el flujo.** |
| Entrega Docs Eko | `docs_delivered_economia` | |
| Fecha de Recibido | `received_date` | |
| Almacén | `destination_warehouse` | Thaba, Latino, Hacendado |
| Transportista | `forwarder` | `-` → vacío |
| Inventario, Notas INV, Facturación (5 columnas) | sus campos | vacías en esta pestaña |
| % Pago, Tiempo … (4) | **no** | traen errores de fórmula (−46350) |

### 2.2 BD 25 M.I — 97 filas — `importacion`

Las mismas columnas que 26 M.I, sin Empresa ni importes (solo fechas de las cuotas). Las 97 están en «Recibido almacén». Las fechas de Jurídico sí vienen (33 y 31).

### 2.3 BD 24 M.I — 51 filas — `importacion`

Sin ID: el proveedor va por nombre y `legacy_code` queda vacío.

| Columna | Campo | Lo que hay |
|---|---|---|
| Proveedor | proveedor por nombre | Raio, Emfiza (5) y Unafide → provisionales |
| Importadora | `importer_id` | |
| Comercial | `comercial` | Aida 33, Mercedes 9, Carlos 6, Claudia 2, Julio 1 |
| Mercancía, Origen | `merchandise`, `origin_country` | |
| Fecha Arribo (ETA) | `eta` | 38 con fecha |
| Transportista | `forwarder` | |
| Fecha Entrada Almacén | `received_date` | **Texto**: «Entrada al almacén (30.04.2024)». La fecha va entre paréntesis (`dd.mm.aaaa` o `dd/mm/aaaa`). |
| No. Contenedor | contenedor | `-` → sin contenedor |
| Fecha Entrega Documentos a Economía | `docs_delivered_economia` | 34 fechas y 10 textos (ver abajo) |
| Observaciones | `notes` | |

- **`status`:** «Recibido almacén» en todas, **salvo la fila 40** (Asc International), que en Observaciones dice «OPERACIÓN DESESTIMADA» → `Desestimada`.
- Las filas 41, 42 (Sucon, Split MILEXUS) y 43 (Kenia) no tienen fecha de entrada: «Recibido almacén», con «Sin fecha de entrada en la hoja: revisar» en `notes`.
- **«Fecha Entrega Documentos a Economía» en texto** (filas 8, 9, 11, 12, 18, 31, 32, 34, 39, 46):
  - Se toma **la última fecha que se pueda leer** del texto («29/08/2024….13/11/2024» → 13/11/2024).
  - Si no hay ninguna («PENDIENTE X HIGIENE», «PEND RECOGER», «PENDIENTE»), queda vacío.
  - En todos los casos el texto original va a `notes`.
  - Cuidado: «20/092024» está mal escrita y no se lee.

### 2.4 BD C.Plaza — 54 filas — `plaza`

Columnas como 26 M.I, con estas diferencias:
- **Tipo Comercialización** → `notes`. Valores: DAP 33, Merc Nacionalizada 12, Venta Plaza 4, Consignación 3, Leasing con opc compra 1, Venta Online 1. Todas son `plaza`.
- **Fecha Carga** → `received_date`. Trae **18 textos**:
  - `AA/MM/DD` en 15 filas (13, 15–27, 44).
  - **Filas 37 y 38: «2606/25»** (falta una barra): léase 25 jun 2026.
  - **Fila 12: «Marmur»** (no es una fecha): vacío, con aviso.
- **Pago Imp USD/CUP** con `-` → vacío. ID2 (siempre «CP») → no.
- No hay contenedores, liberaciones ni almacén en esta pestaña.

| Estado en la hoja | Filas | `status` |
|---|---|---|
| Cargado | 45 | `Cargado` |
| X Confirmación Recogida | 1 | `X Confirmación Recogida` |
| Recibido almacén | 5 (CP2604, CP2605, CP2607, CP2609, CP2615) | `Cargado` (final del flujo de plaza) |
| Primer pago proveedor | 2 (CP2639 Whitehorn, CP2640 Pucara) | `X Cargar` (pagadas, pendientes de cargar) |
| Negociación proveedor | 1 (CP2642 MTG) | `Pospuesta`, con `paused_from_status = "X Cargar"` y motivo «En la hoja: Negociación proveedor» |

### 2.5 BD C.MPM/TCP — 104 filas — `mipyme_tcp`

Las columnas de la plantilla (Origen … Estado Operación) están **vacías en las 104**. Los datos reales están al final:

| Columna | Campo | Lo que hay |
|---|---|---|
| ID | `legacy_code` + proveedor | 96 con código; **8 `#N/A`** (filas al final, separadas por bloques vacíos) → por nombre, `legacy_code` vacío; 4 PNoReg |
| Mercancía | `merchandise` | |
| Doc. Gestión | `notes` («Documento: Conduce») | Conduce 85, Factura 17 |
| Monto Pagado + Moneda 4 | cuota 1 y `total_amount` / `currency` | 66 importes (10 en texto); Moneda USD 79, CUP 17 |
| Forma Pago | `method` de la cuota 1 | Efectivo 65, Transferencia 16, Transferencia exterior 14 |
| Pago Proveedor | `status` de la cuota 1 | Sí 94 → pagado; No 1, ¿? 3, `-` 4 → pendiente |
| Fecha Pago | `date` de la cuota 1 | 91 |
| Entrada Almacén | `received_date` | 103 |
| Observaciones | `notes` | 1 |
| Devolución Cont Transp | **no** | 1 fila trae «Factura» por error |

`status`, en este orden:

| Condición | `status` |
|---|---|
| Fecha Facturado TKC | `Factura entregada` (hoy ninguna) |
| Entrada Almacén | `Recibido almacén` |
| Pago Proveedor = Sí | `Pagado` |
| Si no | `Pago solicitado` |

**Importes sospechosos.** Impórtalos tal cual, pero lístalos en el informe para que Compras los corrija en REAB:

| Fila | ID | Proveedor | Importe | Moneda |
|---|---|---|---|---|
| 79 | MPM14-CP26078 | Labbida | **6.766.422.500** | CUP (la anterior, fila 71, es 6.768.909: falta un punto) |
| 8 | MPM14-CP26007 | Labbida | 1.055.340,00 | **USD** (¿CUP?) |
| 11 | MPM44-CP26010 | Don Kitchem | 2.850.000 | **USD** (¿CUP?) |

### 2.6 BD C.ENac — 112 filas — `nacional`

Igual que MPM/TCP: la plantilla está vacía. **El estado está en «Estado de la operación» (columna 44, AR), no en «Estado Operación» (AA).**

| Columna | Campo | Lo que hay |
|---|---|---|
| ID | `legacy_code` + proveedor (EM/EN) | 1 sin código (`-2653` Mediatex → provisional) |
| Mercancía | `merchandise` | 5 vacías |
| No. Oferta + Emisión oferta | `notes` («Oferta del proveedor PV1010025LP del 13/10/2025») | 59 |
| Pago proveedor (fecha) + Monto Pagado + Moneda | cuota 1, pagada | 64 fechas, 35 importes (18 en texto), EUR 51, USD 23, CUP 2 |
| No. Fact | `notes` («Factura 61000006»), sin `.0` | 80 |
| Recibido | `received_date` | 106 |
| Entrega economía | `docs_delivered_economia` | 52 |
| Observaciones | `notes` | 2 (una dice solo «CUP»: va a notas igual) |

| Estado de la operación | Filas | `status` |
|---|---|---|
| Recibido almacén | 106 | `Cargado` (final del flujo nacional) |
| X Cargar | 1 | `X Cargar` |
| Parcial | 1 | `Parcial` |
| Oferta en Proceso | 4 (EM02-26107, EN13-26108, EM05-26109, EM12-26110) | **No se importan como operación.** Lístalas: el comercial las registra como Oferta. |

---

## 3. BD OP → Ofertas (`supplier_quotes`)

509 filas con datos → **~429 Ofertas** después de agrupar (376 de una fila y 53 de varias). Las ~380 de antes eran solo las filas con ID.

### 3.1 Cómo se agrupan las filas

La fila **principal** es la que tiene **Categoría** (columna E). Abre una Oferta nueva.

Una fila **sin Categoría** se une a la Oferta anterior si:
- su Link tiene el mismo número que el de la principal (`O14 CELORRIO 800` va con `O14 ACEITE`), o no tiene Link;
- y el ID está vacío o es el mismo.

Esto incluye filas que repiten ID y proveedor sin fecha ni comercial (276–277, 281, 302, 307–309, 311–312, 319–321, 326–327).

Si el Link tiene **otro número** (fila 276 `O180` después de `O179`), es una Oferta aparte. La fecha, la categoría y el comercial los toma de la fila anterior. Pasa en 5 casos: filas 226, 276–277, 393–394, 424 y 430.

Las versiones mejoradas (`O47I`, `O234 I…IV`, `O277.1`) traen su propia Categoría, así que son **Ofertas separadas**.

### 3.2 Columnas

| Columna | Campo | Lo que hay |
|---|---|---|
| A ID | proveedor (§B) | 379 con ID; 2 IDs que no son códigos: fila 137 «\`\`» (Apolo) y fila 240 «SUCHEL» (Aldaketa) → por nombre |
| C Principales Items | `merchandise` | |
| D Fecha de Presentación | `received_date` | fechas reales de Excel; las continuaciones no la traen |
| E Categoría | `flow_type` | Importación 248 y DAP 88 → `importacion`; Venta Plaza 50, Merc Nacionalizada 28 y Consignación 7 → `plaza`; Producción Nac 3 → `nacional`. La categoría original va a `notes`. |
| F Link | `legacy_code` (número sin sufijo de documento: `O14`) + `document_url` | **450 hipervínculos**; los de las continuaciones van a `notes` con su texto |
| G Comercial | `comercial` (§C) | Aida 148, Julio 147, Mercedes 77, Claudia 47, Ifrain 7, Carlos 1 |
| H Oferta/Pedido IC | `analysis_url` | **33 hipervínculos**; sin enlace, el texto a `notes` |
| I Observaciones | `notes` | |
| J ESTADO | `status` (§3.4) | |
| K Prioridad CC, M Notas IC | — | **vacías en todo el libro** |
| L Notas CC | `notes` | 1 |
| N Prioridad ELY | `priority` | 3 valores |
| O Notas ELY | `notes` / motivo de `rechazado_me` | 19 |

### 3.3 Proveedores de BD OP sin registrar (→ provisional, §B.4)

62 filas traen Proveedor sin ID. **Solo una se resuelve por nombre** (fila 27, Kinet Commerce → EE110). Las otras 61 son de ~40 empresas que no están en BD C.Prov. Sus estados: DESESTIMADO 42, RECHAZADO M/E 7, RECHAZADO IC 5, **APROBADO 4**, **PENDIENTE M/E 2**, NO PRIORIDAD 1.

Las más repetidas: Marava Trading (5), TITERRO INTERNATIONAL SOLUTIONS (5), Bulga Consultores SL (4), Promos (4), Cinesoft (3), Solymar Mayoristas (3), Mediatex (2), Tanchenstein SL (2), Prodalexc (2), MEC SURL (aprobada, O211)…

Cinesoft y Metalcuba son importadoras que aquí actúan como vendedores: se tratan igual, como proveedor provisional. Las 4 filas de Marava Trading (248–251) no traen comercial ni tiene proveedor del que sacarlo: `comercial` vacío.

### 3.4 Estado

| ESTADO | `status` | `status_reason` |
|---|---|---|
| APROBADO | `aprobado` | — |
| PENDIENTE PROPUESTA COMERCIAL | `pendiente_propuesta_comercial` | — |
| PENDIENTE IC | `pendiente_ic` | — |
| PENDIENTE M/E | `pendiente_me` | — |
| RECHAZADO IC | `rechazado_ic` | Observaciones (Notas IC está vacía en todo el libro) |
| RECHAZADO M/E | `rechazado_me` | Notas ELY; si está vacía, Observaciones |
| CONCURRENCIA | `concurrencia` | Observaciones |
| NO PRIORIDAD | `no_prioridad` | Observaciones |
| DESESTIMADO | `desestimado` | Observaciones o «Desestimada en la hoja» |
| (vacío) | `en_proceso` | — (filas 424 O276 Beya Time y 429 O279 Italia Multi Trading) |

**Estado de una Oferta de varias filas:** si **alguna** de sus filas está APROBADO, la Oferta es `aprobado`; si no, manda la fila principal. Pasa en 5 Ofertas:

| Filas | Proveedor | Estados | Detalle |
|---|---|---|---|
| 12–15 | Aldaketa | DESESTIMADO / NO PRIORIDAD | |
| 102–103 | Richmeat | APROBADO / DESESTIMADO | |
| 243–244 | MTG | APROBADO / DESESTIMADO | |
| 306–309 | ELECTRONIC COMMERCE INTERNATIONAL | APROBADO / DESESTIMADO | O205: «1 gal» y «40 OZ» aprobados; «24 Oz» y «Huevos» desestimados |
| 325–327 | Kaluch Export&Import | APROBADO / DESESTIMADO | |

El estado de cada documento va a `notes` («O205 24 Oz: desestimado»). En REAB la Oferta se aprueba entera, no producto a producto.

---

## 4. BD Créditos a favor → `supplier_credits` (21 filas)

| Columna | Campo |
|---|---|
| ID | Proveedor = lo que va antes del guion. Con guion → `operation_code` (texto). |
| Proveedor | Solo cuando el ID está vacío. **Con ID se ignora**: a veces es la importadora (fila 3 «OFICINA DEL HISTORIADOR» con EE37, fila 8 «METALCUBA» con EE52). Va a `notes`. |
| Tipo Comercialización | `notes` |
| Comercial | `comercial` (Ifrain 7, Julio 6, Aida 4, Claudia 2, Mercedes 1, Evelio 1) |
| Doc de referencia | `reference_doc` |
| Monto + Moneda | `amount`, `currency` (USD 13, EUR 5, CUP 2, MLC 1). 3 importes en texto. Fila 11 (EM09) **−53,00 EUR** «deuda por tasa de cambio»: se importa negativo. |
| Concepto | `concept` |
| Estado | `status` (Liquidado 14, Pendiente 7) |
| Doc liquida | `settled_by_doc` |
| Observaciones | `notes` |

- Filas sin ID: 21 «Bucanero» → EM01 por nombre; 17 «CITRICOS CARIBE» → provisional.
- **`operation_code`:** 8 créditos apuntan a operaciones que están en el libro (EE37-2521, EE83-2541, EE52-2544, EE89-2584, EE85-2614, EE71-CP2610, EE63-CP2612, EE71-CP2619): enlázalas por `legacy_code`.
- Los otros 8 apuntan a operaciones que **no** están en el libro (EM06-2577, EN09-2541 ×2, EN18-CP2541, EM01-2587, EM09-25102, EE38-2574, EE97-2651): se guarda el código como texto, sin enlace.

---

## 5. Informe del `dry_run` que necesitamos

1. Filas importadas y saltadas **por pestaña**, con estas cifras de referencia:

   | Pestaña | Filas |
   |---|---|
   | BD Imp | 55 |
   | BD C.Prov | 258 proveedores |
   | 26 M.I | 106 |
   | 25 M.I | 97 |
   | 24 M.I | 51 |
   | C.Plaza | 54 |
   | C.MPM/TCP | 104 |
   | C.ENac | 108 + 4 no importadas |
   | BD OP | ~429 Ofertas |
   | Créditos | 21 |

2. Proveedores **provisionales** creados (código SR…, nombre, pestaña y fila) y si quedaron activos.
3. Las 4 «Oferta en Proceso» de C.ENac.
4. Fechas e importes que no se pudieron leer, y los 3 importes sospechosos de §2.5.
5. Proveedores nuevos que crea el paso 0.
