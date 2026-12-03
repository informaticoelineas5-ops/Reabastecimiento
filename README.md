# REAB · Sistema de Reabastecimiento

Sistema web de Mercado Elíneas para decidir qué reabastecer y llevar la compra hasta que llega la mercancía. Con él se consultan los índices de venta, la cobertura y las existencias, se revisan las ofertas de los proveedores, se arma la propuesta y se sigue cada pedido y cada operación.

**Lo usan:** comerciales de compras, Inteligencia Comercial (IC), revisores (M/E), supervisores, inventario y auditores.

| | |
| --- | --- |
| **Producción** | https://reabastecimiento.mercadoelineas.com |
| **Responsable** | Dariel (primero) · segundo: *por definir* |
| **Versión** | la que figura en `package.json`; también se ve al pie de la barra lateral |
| **Manual de usuario** | `public/manual-reabastecimiento.html` (en producción: `/manual-reabastecimiento.html`) |

## Cómo funciona

Es una aplicación web de una sola página: React 18, Vite, Tailwind, shadcn/ui, TanStack Query y HashRouter. No tiene servidor propio. La web se publica como archivos estáticos en Hostinger y lee y escribe a través de las APIs de la empresa.

| Depende de | Para qué |
| --- | --- |
| **IS / Identity Server** (`apiauth.mercadoelineas.com`) | Inicio de sesión, roles del sistema `api-reab` y tablero de solicitudes |
| **API de REAB** (`apireab.mercadoelineas.com/api/v1`) | Pedidos, ofertas, operaciones, proveedores, bodegones, U/C y demás datos propios |
| **API general de Elíneas** (`api.mercadoelineas.com/api`) | Catálogo de productos, existencias y ventas |
| **Supabase** (heredado) | Tablas antiguas que aún no se han pasado a la API de REAB; está en migración |
| **TKC** | Ejecución de transferencias desde Bodegones; el usuario escribe sus credenciales en cada uso y no se guardan |

### Roles

Los roles se otorgan en el IS. La web los lee al iniciar sesión, y la API de REAB comprueba en cada llamada que el usuario tenga permiso. El detalle de qué puede hacer cada rol está en [PERMISOS_REAB_POR_ROL.md](PERMISOS_REAB_POR_ROL.md).

| Rol | Qué hace |
| --- | --- |
| admin | Acceso total |
| supervisor | Compras, bodegones y catálogos |
| comercial | Importa catálogos, registra ofertas y arma pedidos (solo los suyos) |
| analista | Inteligencia Comercial: revisa ofertas y cantidades; trabaja con Bodegones |
| revisor | Aprueba ofertas y pedidos (M/E) |
| inventario | Índices, ranking y catálogo; consulta pedidos |
| auditor | Ve y descarga todo, sin poder crear, modificar ni borrar |

## Trabajar en local

Necesitas Node 20 o superior.

```bash
npm install
cp .env.example .env.local   # y rellena los valores (los da el responsable)
npm run dev                  # http://localhost:5173
```

Variables de entorno (en `.env.local`, que nunca se sube al repositorio):

| Variable | Uso |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase heredado |
| `VITE_EXT_SUPABASE_URL`, `VITE_EXT_SUPABASE_ANON_KEY` | Importaciones de datos externos (opcional) |
| `VITE_SERVICE_KEY` | Clave de servicio que se envía al IS al iniciar sesión. Ver «Problemas conocidos». |

Todo lo que empieza por `VITE_` termina dentro del JavaScript que descarga el navegador. Ahí solo deben ir valores que se puedan publicar; nunca claves de servicio de Supabase ni contraseñas.

Antes de dar un cambio por bueno:

```bash
npx eslint <archivos cambiados>
npm run build
```

Las reglas de diseño (colores, tipografía, componentes) están en [DESIGN.md](DESIGN.md), y las de trabajo en el repositorio en [CLAUDE.md](CLAUDE.md).

## Versiones y despliegue

**Ramas:** se trabaja en `desarrollo`. A `main` pasa solo lo que va a producción, después de probarlo en local y de que Jasan o Lester lo aprueben.

**Publicar una versión:**

1. En `desarrollo`, sube el número en `package.json` (`3.0.0` → `3.0.1` para correcciones, `3.1.0` para funciones nuevas). Añade sus notas arriba del todo en `src/data/changelog.js`, con el mismo número. Al entrar, los usuarios las ven en «Novedades».
2. Prueba en local con la lista corta: iniciar sesión con dos roles distintos, abrir las pantallas que tocó el cambio en modo claro y en modo oscuro, y repetir la acción principal del cambio.
3. Pasa a `main` y etiqueta la versión:
   ```bash
   git checkout main
   git merge desarrollo
   git tag -a v3.0.1 -m "REAB 3.0.1"
   ```
4. Compila y sube. Hazlo después de las 16:00 y avisa por los grupos a los implicados:
   ```bash
   npm run build
   ./deploy-ssh.ps1          # copia dist/ a Hostinger por SSH
   ```
5. Anota en la solicitud correspondiente la versión desplegada.

**Revertir.** Si algo falla después de desplegar, se vuelve primero a la versión anterior y la causa se investiga después:

```bash
git checkout v3.0.0       # la última etiqueta que funcionaba
npm run build
./deploy-ssh.ps1
git checkout main
```

La barra lateral muestra la versión que está en producción. Pasando el ratón por encima se ve la fecha en que se compiló.

## Problemas conocidos

| Problema | Solución |
| --- | --- |
| `npm run build` se queda sin memoria (error 1455 en Windows) | El script ya reserva 4 GB (`--max-old-space-size=4096`) y Vite parte el bundle en trozos. Si aun así falla, cierra programas y vuelve a compilar. |
| `VITE_SERVICE_KEY` queda visible en el JavaScript publicado | Cualquier variable `VITE_` se incrusta en el bundle. Lo correcto es que el IS no exija esa clave a una web pública, o que la añada un servidor intermedio. Está pendiente de decidir con el responsable del IS. |
| Parte de los datos aún se leen de Supabase | Migración en curso a la API de REAB (base central). Los pedidos al backend están en los archivos `PEDIDO_BACKEND_*.md`. |
| Un módulo muestra «Datos de ejemplo» | Su endpoint aún no existe en la API de REAB. El aviso desaparece solo cuando el backend lo publica. |
| Tras desplegar, alguien sigue viendo la versión anterior | Debe recargar la página con Ctrl+F5. Comprueba la versión al pie de la barra lateral. |

## Documentación del repositorio

- `PEDIDO_BACKEND_*.md`, `BACKEND_*.md`, `CONTRATO_FRONT_*.md`: lo acordado con el backend, por módulo.
- `GUIA_CAPACITACION.md`: guion para capacitar a los comerciales.
- `DESIGN.md`: identidad visual Elíneas y cómo se adaptó al REAB.
- `postman/`: colección para probar la API de REAB.
