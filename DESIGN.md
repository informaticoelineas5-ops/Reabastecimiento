---
name: REAB — Reabastecimiento (identidad Elíneas)
description: Panel de gestión de compras de Mercado Elíneas con la identidad visual corporativa de Elíneas S.U.R.L. (guía común a todos los sistemas, dic-2026).
---

# Identidad visual Elíneas — aplicada al REAB

La sección «Guía de marca» es la guía común a todos los sistemas, tal como la entregó diseño (extraída de la landing). La sección
«Adaptación en el REAB» dice cómo se aplica aquí y qué se dejó fuera a propósito. Si algo no está en ninguna de las dos, se deriva
de los tokens; no se inventa.

---

## Adaptación en el REAB (2026-12-02)

**Dónde vive cada cosa**
- Tokens (oklch): `src/index.css` (`:root` y `.dark`). Tailwind los lee en `tailwind.config.js` con
  `color-mix(in oklch, var(--x) calc(<alpha-value> * 100%), transparent)`, así que `bg-primary/10` sigue funcionando.
  En código, nunca `hsl(var(--x))`: usar `var(--x)` o `color-mix(in oklch, var(--x) N%, transparent)`.
- Fuentes: `@fontsource-variable/roboto` y `@fontsource-variable/roboto-condensed` (importadas en `src/main.jsx`).
  `font-sans` = Roboto Condensed (cuerpo); `font-heading` = Roboto (h1–h6 la usan solas).
- Layout: componente sidebar de shadcn (`src/components/ui/sidebar.jsx`) en `src/Layout.jsx`. Cabecera del sidebar = marca
  («E» roja + «líneas» azul) y nombre del sistema; enlaces agrupados por sección; página activa con barra roja de 4 px.
  Se contrae a iconos (Ctrl+B o el botón de la barra superior); el estado se guarda en `reab_sidebar_collapsed`.
- Modo oscuro por defecto (`index.html`): claro solo si el usuario lo eligió (`localStorage.theme = "light"`).
- Login: mismo diseño de antes, siempre con los colores del modo oscuro (clase `dark` local) y la franja del degradado de marca.

**Decisiones propias del REAB**
- `--accent` es el rojo de marca. En shadcn, `bg-accent` era el fondo de hover de menús/selects/calendario: ahí se cambió a
  `bg-muted` (la guía dice que `--muted` es el hover de listas). Donde el código usaba `accent` como «correcto/activo» (verde)
  ahora usa `success`.
- Estados del sistema (`--success`, `--warning`, `--info`) no están en la guía: se mantienen los del REAB, pasados a oklch.
  El rojo de marca no se usa para estados; los errores usan `--destructive`.
- `--primary-text`: en modo oscuro el azul de marca (L 37 %) no se lee como texto sobre el fondo oscuro, así que `text-primary`
  usa el azul mezclado al 35 % con blanco (la misma mezcla que la guía da para `--ring` en oscuro). Las superficies azules
  (`bg-primary`) no cambian.
- **Escala tipográfica no aplicada.** La guía (cuerpo 25 px, títulos de tarjeta 28 px) está pensada para la landing; en un panel de
  tablas densas obligaría a desplazarse constantemente. Se mantienen los tamaños del sistema (14 px en tablas y formularios, que es
  lo que la guía da para «controles de formulario» desde 768 px) y se aplican familias, pesos y colores.
- **No aplicados por ser de la landing:** columna única de 64 rem (el REAB necesita todo el ancho para las tablas), animaciones
  ligadas al scroll, marquee, portada a pantalla completa.
- Controles: los inputs y botones siguen en 36 px de alto (no 44 px) por densidad; el login sí usa 44 px.

**Fase 2 (2026-12-02): colores fijos pasados a tokens** (941 usos en 37 archivos + hex de la Agenda y la ficha de producto).
Correspondencia usada, y la que debe seguir el código nuevo:
- verde/esmeralda/lima/teal → `success` · ámbar/amarillo → `warning` · naranja en escalas de urgencia → `urgent`
  (mezcla de `destructive` y `warning`: franja 1–7 días, DÉFICIT) · rojo/rosa → `destructive` · azul/cielo/cian → `info` ·
  violeta (índices de venta, «acentos de datos») → `primary` · grises → `muted`, `muted-foreground`, `border`, `foreground`.
- Intensidad: fondo suave `bg-x/10`–`/25`, borde `border-x/25`–`/40`, sólido `bg-x`. Sin variantes `dark:`: los tokens cambian solos.
- `text-success/warning/info/destructive/urgent` usan `--*-text` (más oscuros en claro, más claros en oscuro) para que se lean.
- Sin colores fijos: solo quedan `bg-white` tras las fotos de producto y los velos `bg-black/xx` sobre imágenes, y el logo de
  Google en el login. `src/pages/purchasing/*` es legado sin rutas y no se tocó.
- Los gráficos reales usan `--chart-1…5` (escala de rojos de la guía); `chart-*` no se usa para estados.

---

## Guía de marca (Elíneas S.U.R.L.)

Guía para rediseñar páginas web con la identidad visual de Elíneas S.U.R.L. Extraída del código de la landing
(`src/assets/css/global.css` y componentes). Úsala como fuente de verdad: si algo no está aquí, se deriva de estos tokens, no se inventa.

**Carácter de marca:** corporativo, sobrio y confiable. Mucho blanco, azul profundo como ancla, rojo usado con muy poca superficie
pero muy intencionado. Tipografía Roboto grande y legible, esquinas suavemente redondeadas, sombras discretas y movimiento ligado al scroll.

### 1. Color

Todos los colores se definen **únicamente en oklch** como variables CSS. Usa siempre el token; nunca hex/rgb sueltos.

#### 1.1 Paleta de marca

| Rol | Token | oklch | Uso |
|---|---|---|---|
| **Primario** (azul) | `--brand-blue` / `--primary` | `oklch(37.1% 0.173 262.1)` | Acciones principales, enlaces hover, nombre de marca, foco (`--ring`), acentos de datos |
| **Secundario** (gris azulado) | `--brand-gray` / `--secondary` | `oklch(41.7% 0.039 265.7)` | Elementos secundarios, acciones secundarias, texto de apoyo sobre fondos claros |
| **Accent 1** (rojo) | `--brand-red` / `--accent` | `oklch(58.3% 0.234 25.5)` | Títulos de sección (mayúsculas), subrayados de enlaces, barras decorativas, indicadores de acción, bandas |
| **Accent 2** (azul tinta) | `--brand-ink` | `oklch(23.1% 0.067 258.7)` | **Color del texto de cuerpo** (`--foreground`) |
| Accent 2b (tinta de tarjeta) | `--brand-ink-card` | `oklch(32% 0.09 259)` | Encabezados de tarjeta / bloque (`t-card`) |
| Blanco | `--background`, `--card`, `--popover` | `oklch(100% 0 0)` | Fondo de página, tarjetas, inputs |
| Negro | — | `oklch(0% 0 0)` | Solo titulares grandes, nombres de personas, títulos de formulario |

> El azul de acento es la **tinta oscura** (`--brand-ink` / `--brand-ink-card`), mismo tono (≈259–262°) que el primario pero más oscura.
> Úsala para texto y encabezados; reserva `--brand-blue` para superficies y acciones.

#### 1.2 Derivados con transparencia

| Token | Valor | Uso |
|---|---|---|
| `--brand-blue-soft` | azul de marca al 35 % | Bordes/conectores, fondos tenues |
| `--brand-blue-section` | azul de marca al 55 % | Extremo de degradados de sección |
| Avatar / marca de agua | azul al 8 % (fondo), 35 % (icono), 10 % (logo) | Avatares y logo-marca de agua en tarjetas |
| Texto secundario | `--foreground` al 70–80 % | Párrafos de apoyo, taglines |
| Fondo footer | `--muted` al 40 % | Pie de página |

#### 1.3 Tokens semánticos (estilo shadcn)

| Token | Light | Notas |
|---|---|---|
| `--background` | `oklch(1 0 0)` | Blanco |
| `--foreground` | `var(--brand-ink)` | Texto |
| `--card`, `--popover` | blanco | Superficies elevadas |
| `--primary` / `--primary-foreground` | azul de marca / blanco | |
| `--secondary` / `--secondary-foreground` | `oklch(41.7% 0.039 265.7)` / blanco | |
| `--accent` / `--accent-foreground` | rojo de marca / blanco | |
| `--muted` | `oklch(0.963 0.002 197.1)` | Fondos suaves, hover de listas |
| `--muted-foreground` | `oklch(0.48 0.021 213.5)` | Placeholders, roles, copyright |
| `--border`, `--input` | `oklch(0.925 0.005 214.3)` | Bordes finos de 1 px |
| `--destructive` | `oklch(0.577 0.245 27.325)` | Errores de validación |
| `--ring` | `var(--brand-blue)` | Foco |
| `--chart-1…5` | escala de rojos (`0.808 0.114 19.6` → `0.444 0.177 26.9`) | Gráficos |

#### 1.4 Modo oscuro (clase `.dark`)

`--background oklch(0.148 0.004 228.8)`, `--foreground oklch(0.987 0.002 197.1)`, `--card/--popover oklch(0.218 0.008 223.9)`,
`--muted oklch(0.275 0.011 216.9)`, `--muted-foreground oklch(0.723 0.014 214.4)`, `--border oklch(1 0 0 / 10%)`,
`--input oklch(1 0 0 / 15%)`, `--destructive oklch(0.704 0.191 22.216)`, `--ring` = azul de marca mezclado 35 % con blanco.
Primario, secundario y accent **no cambian**.

#### 1.5 Reglas de uso del color

- Proporción aproximada: **~85 % blanco/neutros, ~10 % azul, ~5 % rojo**.
- Texto: tinta oscura sobre blanco. Texto blanco solo sobre azul primario, gris secundario o rojo.
- El rojo **nunca** es el fondo de un botón principal ni de grandes superficies; aparece en títulos de sección, detalles
  (barras de 4 px, subrayado de enlaces, indicador de acción), bandas de color y encabezados de pie.
- **Degradado de marca:** `linear-gradient(90deg, var(--brand-blue), var(--brand-red))`, como franja fina (4 px) separadora.
- Énfasis dentro de una palabra o marca: una letra en rojo, el resto en azul (**E**líneas).
- Contraste: el texto de cuerpo supera AAA; no bajes de 70 % de opacidad para texto con contenido.

### 2. Tipografía

| Variable | Familia | Uso |
|---|---|---|
| `--font-heading` | **Roboto Variable** (fallback Roboto Fallback → Arial) | Títulos, subtítulos, titulares, formularios, nombres |
| `--font-body` | **Roboto Condensed Variable** (fallback Roboto Condensed Fallback) | Todo lo demás |

Fallbacks con `size-adjust` (Roboto 99.78 %, Roboto Condensed 88.83 %). `html` usa `--font-body`; h1–h6 `--font-heading`.
`text-wrap: balance` en body; `text-wrap: pretty` en párrafos.

Escala de la landing (interlineado 1.2): cuerpo 25 px, encabezado de tarjeta 28 px (700, `--brand-ink-card`), cursiva 30 px,
título de sección 20 px (rojo, MAYÚSCULAS, precedido de `_ `), subtítulo 30 px, display 36→48 px. Navegación 16 px; auxiliares
14 px (500); controles de formulario 16 px móvil / 14 px desde 768 px; errores 12 px. Cifras con `tabular-nums`.
(En el REAB no se aplica la escala de la landing; ver «Adaptación».)

### 3. Layout y espaciado

Columna única de 64 rem (landing). Secciones con `padding-block` 2.5/3.5 rem. Tarjetas 1→2 columnas desde 768 px, `gap: 2rem`.
Formularios `gap: 1rem`, 2 columnas desde 640 px. Escala de espacio de 4 px. Breakpoints 640/768/1024/1280.

### 4. Radios

Base `--radius: 0.625rem` (10 px): `sm` ×0.6 = 6 px (items pequeños), `md` ×0.8 = **8 px** (inputs, botones, menús),
`lg` = **10 px** (superficies flotantes, tarjetas, paneles), `xl` ×1.4 = 14 px (acción destacada), `2xl` ×1.8 = 18 px
(contenedores grandes), `3xl` ×2.2, `4xl` ×2.6, píldora para decoración fina, chips y avatares.
Regla: **controles 8 px, contenedores 10 px, acción destacada 14 px, decoración fina píldora.**

### 5. Elevación y sombras

Neutras (negro al 5–10 %), nunca coloreadas salvo el halo rojo del indicador activo.
`shadow-sm` `0 1px 2px rgb(0 0 0 / .05)` · `shadow-md` `0 4px 6px -1px rgb(0 0 0 / .1), 0 2px 4px -2px rgb(0 0 0 / .1)` ·
`shadow-lg/xl` `0 10px 15px -3px rgb(0 0 0 / .1), 0 4px 6px -4px rgb(0 0 0 / .1)` · tarjeta en capas (`shadow-layered`) ·
foco `0 0 0 3px` ring al 50 % · error `0 0 0 3px` destructive al 20 %. Bordes `1px solid var(--border)`.

### 6. Movimiento

Microinteracciones 150–300 ms con `cubic-bezier(0.22, 1, 0.36, 1)`; hover `translateX(2px)`/`scale(1.1)`, press `scale(.95)`.
Respetar `prefers-reduced-motion`. (Animaciones ligadas al scroll y marquee: solo landing.)

### 7. Accesibilidad

Foco visible `outline: 2px solid var(--ring); outline-offset: 2px`. Objetivos táctiles ≥ 40–44 px. `aria-invalid`,
`aria-current`, `aria-label` en navegación y menús. Contraste AAA con la tinta.

### 8. Tono e iconografía

Frases cortas y directas; títulos de sección en mayúsculas por CSS. Iconos de trazo (2–3, round caps, `currentColor`), 14–22 px.
Logos en SVG con sus colores propios.

### 9. Checklist

1. Modo oscuro por defecto; en claro, `--brand-ink` para el texto.
2. Rojo y azul solo de acentuación.
3. Roboto para títulos, Roboto Condensed para el resto.
4. Acción principal en azul primario; objetivos táctiles de 44 px.
5. Radios: 8 px controles, 10 px contenedores, 14 px acción destacada, píldora para detalles.
6. Sombras neutras y discretas; borde fino `--border`.
7. Rojo solo como acento (barras, subrayados, banda, encabezados de pie).
8. Respetar `prefers-reduced-motion`.
9. Foco visible azul, objetivos ≥ 44 px, contraste AAA.
10. Verificar móvil.
11. Layout con el componente sidebar de shadcn: enlaces en el sidebar; la información propia del sistema en su cabecera.
12. Login: mismo diseño, con los colores y estilos nuevos.
