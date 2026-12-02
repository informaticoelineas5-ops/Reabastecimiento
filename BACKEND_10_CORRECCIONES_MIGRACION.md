# Correcciones a la migración (dump del 27/11)

Lo principal está bien: proveedores con su código, O205 con ELECTRONIC COMMERCE y las cuentas 55 / 520 / 423 / 21. Falta esto:

## Backend

1. **Vigencia de las Ofertas abiertas.** Quitar el `NOT NULL` de `supplier_quotes.valid_until` y dejarlo vacío en las 35 abiertas (`en_proceso`, `pendiente_*`, `concurrencia`).
2. **Buscar por `legacy_code`.** Confirmar que funciona el filtro `legacy_code` / `legacy_code_like` y la búsqueda `q` en `/supplier-quotes` y `/operations`.
3. **Códigos sin prefijo.** Hay 13 operaciones con códigos que empiezan por guion: `-2404`, `-2414`, `-2417`, `-2418`, `-2430`, `-2434`, `-2437`, `-2654`, `-26207`, `-26222`, `-26241`, `-26253`, `-26319`. Deben llevar el código del proveedor (`SR003-2414`, `PNoReg-26207`…). Estas 13 también tienen vacío el campo `comercial`.
4. **Importes multiplicados por 1000.** EE37-2620 tiene 20.103.252 € y debe ser 20.103,252 €. EE37-2621 tiene 13.402.168 € y debe ser 13.402,168 €. Los números con 3 decimales se leen como miles.
5. **El código de la operación debe ser el ID de la hoja.** Hoy 354 operaciones tienen un `code` distinto de su `legacy_code`, y algunos coinciden con el ID de otra operación de la hoja. Por ejemplo, un crédito menciona EE38-2574, y en REAB ese código es de otra operación. Cuando la fila tenga ID, ese es el `code`; si no tiene, se genera.
6. **Filas `#N/A` de BD C.MPM/TCP.** Las filas 109, 121, 133, 145, 157, 169, 181 y 193 quedaron sin `legacy_code`. Poner la fila de origen en `notes`.
7. **Paso 5 sin correr.** `nomenclator_values` está vacía.
8. **Auditoría.** Se registra el campo `status_reason` en operaciones, pero esa columna no existe. Revisar.
9. **Comercial → usuario.** Hay que igualar los nombres:
   - «Aida» → «Aida Sacerio» y «Julio» → «Julio Amor ELINEAS».
   - Mercedes, Claudia, Ifrain, Carlos, Gabriela y Evelio no tienen usuario.
10. **Borrar datos de prueba:**
    - `offers` DEMO y ACME, `products` DEMO.
    - Filas «texto» en `inventory_snapshots`, `distributions` y `connectors`.
    - `import_logs`, el alias «Perro caliente jesucisto».
    - Entradas TEST\* en `audit_log`.
    - Usuarios de prueba (Comercial / Analista / Revisor / Admin Test, ci01), si ya no se usan.

## Compras (para el libro)

11. Darles su código real a SR001–SR045.
12. SR006 Cinesoft, SR033 Metalcuba y SR045 Citricos Caribe están también en BD Imp. Hay que decir si son proveedor o importadora.
13. Heider TCP está dos veces: MPM31 y TCP13.
14. Hay importes dudosos en BD C.MPM/TCP:
    - MPM14-CP26078: 6.766.422.500 CUP.
    - MPM14-CP26007: «1.055.340.00».
    - MPM44-CP26010: 2.850.000 USD.
    - Varios escritos con puntos, que no se sabe si son miles o decimales.
15. Las 4 filas «Oferta en Proceso» de BD C.ENac (EM02-26107, EN13-26108, EM05-26109, EM12-26110) no se importaron.
16. En BD OP hay ID mal escritos: la fila 137 dice «``» (es Apolo) y la fila 240 dice «SUCHEL» (es Aldaketa).
17. Falta decidir qué hacer con Merc Nacionalizada y Consignación. Ahora están como Venta Plaza.
