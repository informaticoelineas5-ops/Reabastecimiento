# Respuestas al backend: fórmulas del front

Nota: `coverage_days`, `stock_status`, `ideal_proposal`, `coverage_threshold` y `target_days` eran nombres propuestos en el .md. El front usa los de abajo.

## 1. `iavg`
Media simple de los índices elegidos. Los vacíos (`null`/no numéricos) se **ignoran**: no cuentan como 0 ni entran en el divisor. Un 0 real sí cuenta. Sin valores → `null` (se trata como 0 = SIN VENTAS).
```
iavg = sum(vals) / vals.length      // vals = índices elegidos con valor
```
Fuente de índices: `rdp-ind-general-diario`, por `idTienda`.

**Valores por defecto** (si el front no envía nada):
- `indices`: `prom_ventas_diario_top_max_2`, `prom_ventas_diario_mayor_0`, `prom_ventas_diario_ult_1_mes`
- `min_days` = 30 · `max_days` = 90

## 2. Existencia
Campo `cantidad` de `indg_ap_sub` (física del almacén). No se suma reserva ni existencia de tienda.

## 3. Cobertura, estado y propuesta
`upc` = `pack_multiple` si > 1, si no 1. `ceil_m(v) = upc<=1 ? ceil(v) : ceil(v/upc)*upc`.
```
stock_min = iavg>0 ? ceil_m(iavg * min_days) : 0
stock_max = iavg>0 ? ceil_m(iavg * max_days) : 0
```
**Estado** (en este orden): `iavg` nulo/0 → SIN VENTAS · `ef==0` → AGOTADO · `ef<=stock_min` → DÉFICIT · `ef>stock_max` → EXCESO · si no → GARANTIZADO.

**Propuesta**:
```
target = iavg * max_days
diff   = ef < target ? target - ef : stock_max - ef
propuesta = ceil_m(diff)          // iavg>0; si no, 0
```
No se recorta en 0: puede ser negativa (exceso). `coverage_days` (`ef/iavg`) no lo usa el front; es opcional.

## 4. Tendencia
Ritmo diario del mes en curso vs mes anterior (campos `vm*` de `indg_ap_sub`):
```
si día_del_mes < 5 → null
ant = vmVentasMesAnterior / días_mes_anterior   (si ant<=0 → null)
act = vmVentasMesActual / día_del_mes
pct = round((act/ant - 1)*100)
sube si pct>=20 · baja si pct<=-20 · estable en otro caso
```

## 5. Precios por plataforma
Salen de `/reports/vd-latest` (no de `rdp-ind-vd`), filtrando por `idTienda` (si no hay filas, por `codigo`). Una fila por almacén (`warehouseKey`, `warehouseName`):
`costo` → Precio Costo · `venta` → Precio Venta · `directa` → Precio Directa · `precioTienda` → Precio Tienda.
