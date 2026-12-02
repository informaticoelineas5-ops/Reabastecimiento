# Preguntas al backend: forma de las respuestas

El front ya está conectado a la colección. Hay datos cuya forma no sale de la documentación; lo leemos con varios nombres posibles, pero conviene confirmarlo. Con pegar un ejemplo de respuesta basta.

1. **`GET /operations/{id}`**: un ejemplo completo. Sobre todo:
   - `paid_pct`: ¿escala 0–100 o 0–1?
   - `payments[]`: ¿qué campos trae cada cuota (`n`, `date`, `amount`, `currency`…)? ¿Tiene `method` o `status`?
   - Valores posibles de `docs_delivered_economia`, `health_release`, `veterinary_release`, `phytosanitary_release`.
2. **ONURE y ozono:** el protocolo pide revisarlos por operación. ¿Habrá `onure_release` y `ozone_release`? Hoy no están y el front los oculta.
3. **Nombres en las lecturas (opcional):** que `/operations` traiga también `supplier_name` y `importer_name`; ahora el front los busca aparte con `/suppliers` e `/importers`.
4. **`GET /operations/{id}/history`**: un ejemplo de fila (¿`who`, `when`, `field`, `from`, `to`?).
5. **`GET /reports/suppliers-summary`** (y `operations-summary`): un ejemplo de `rows` y de `totals`. ¿Con qué nombre viene la columna del grupo?
6. **`GET /agenda/events`**: un ejemplo de evento de cada tipo (`date`, título, id de la operación u oferta…).
7. **`GET /meta/enums`**: pegar la respuesta. El front usa su propia lista de los 21 estados de operación; si el servidor los publica ahí, los leeríamos de allí.
8. **Estados de `supplier-credits`**: ¿qué valores hay además de `Pendiente` y `Liquidado`?
9. **`comercializacion_types`** (proveedores): ¿es una lista de textos? El front la envía junto a `comercializacion_type`.


## Importadoras: campos que faltan (pestaña «BD Imp»)
Hoy `/importers` solo admite `name`, `notes`, `is_active`. La pestaña tiene más datos que el front ya sabe mostrar (los lee si vienen):
- `address` (Dirección) · `contacts[]` hasta 6 con `{ name, position, phone }` (Contacto 1..6 con Cargo y Teléfono) · `contract_e` y `contract_s` (booleanos: «Ctto E» y «Ctto S»).
- ¿Pueden añadirlos al recurso (lectura y escritura) y al importador `/admin/import/importers`? Si prefieren otros nombres, el front se adapta.
- Totales calculados de la pestaña (26 Imp E / DAP E / Imp S / DAP S, Total Gral, operaciones 26/25/24, T. Elineas / Sumi / Tete, última operación): ¿pueden venir en `/reports/importers-summary`, con las claves que quieran, por empresa y año?
