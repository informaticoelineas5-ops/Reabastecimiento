# Solicitudes de tareas: lo que necesita el front del backend de REAB

**Para:** backend · **De:** frontend REAB

## Por qué hace falta
La integración con el Identity Server exige clave de servicio (`X-Service-Key`) y una cuenta admin del sistema. **No pueden ir en el navegador.** El backend de REAB debe hacer de intermediario: el front solo habla con `/support-requests` (con el token normal de REAB) y el backend llama al IS.

Mientras `/support-requests` responda 404, el front funciona con datos de ejemplo (banner amarillo). Al publicarlo se conecta solo.

## Requisito
**Todos los roles** deben poder usar las solicitudes (comercial, analista, revisor, inventario, supervisor…), y **cada usuario solo ve las que él creó** (el admin ve todas). Hoy solo funciona para el admin de `api-reab`, porque el Identity Server rechaza (403) a los demás.

## Endpoints de REAB (todos con el Bearer del usuario)

| Método y ruta | Hace | IS |
|---|---|---|
| `GET /support-requests` | Lista **las solicitudes del usuario** (admin: todas) | `GET /api/tasks/systems/{slug}/requests`, filtrada |
| `POST /support-requests` | Crea la solicitud | `POST /api/tasks/systems/{slug}` |
| `GET /support-requests/{id}` | Detalle con `messages` | `GET …/requests/{id}` |
| `POST /support-requests/{id}/messages` | Mensaje al equipo | `POST …/requests/{id}/messages` |

- **Quién pidió:** el IS ve una sola cuenta de servicio. REAB debe guardar `id IS ↔ usuario REAB` y filtrar la lista por usuario. Además, añadir al inicio de `description`: `Solicitante: <nombre> (<email>)`.
- **Crear** (el front solo envía estos): `title` (≤150), `description`, `priority` (`high|medium|low`), `dueDate?` (`AAAA-MM-DD`), `labels?` (≤5 de ≤30), `links?` (`[{url}]`, ≤10, http/https), `color?` (`gray|red|orange|yellow|green|teal|blue|purple`), `subtasks?` (`[{title}]`, ≤50). `departmentId` no se envía: si hace falta, el backend lo fija según el usuario. Pasarlos tal cual; **no** enviar otros campos (el IS responde 400).
- **Mensaje:** `{ body (≤2000), client_message_id }`. Usar `client_message_id` como `Idempotency-Key` hacia el IS.
- **Respuesta de lista/detalle:** la misma forma que el IS (`id, title, description, status, column, priority, dueDate, assignees, subtasksTotal, subtasksDone, messages[{id,direction,author,body,createdAt}], createdAt, updatedAt`). `status`: `received | in_progress | completed`.
- Un usuario solo puede ver/escribir en **sus** solicitudes (403/404 en las demás).
- Errores del IS: 401 → el backend renueva el JWT (dura ~15 min) y reintenta una vez; 429 → pasar `Retry-After`; 404 → 404.

## Webhook (solo backend)
El endpoint `https://…/hooks/elineas` lo recibe el backend de REAB (firma HMAC sobre el cuerpo exacto, anti-replay 5 min, idempotente por `X-Elineas-Delivery`). Guarda el estado/respuestas; el front consulta `GET /support-requests/{id}` cada 30 s con el detalle abierto y la lista cada 60 s. Si más adelante hay notificaciones en vivo, avísenos.

## Reporte de fallos (opcional, también solo backend)
El backend de REAB puede reportar sus 5xx a `POST /api/tasks/systems/{slug}/failures` (fire-and-forget, timeout 3 s, un reporte por fallo cada ~60 s, headers/body redactados). El front no interviene.

## Estándar del departamento (30-nov-2026): estados, prioridades y clasificación
El front ya muestra el vocabulario del estándar (`src/data/solicitudes.js`). Para que sea exacto, el IS/backend debería:

- **`status` con los 7 estados del estándar:** `creada`, `asignada`, `recibida`, `en_proceso`, `en_espera`, `en_revision`, `finalizada`. Mientras siga devolviendo `received | in_progress | completed`, el front traduce así: `received` sin técnico → Creada, con técnico → Asignada; `in_progress` → En proceso; `completed` → Finalizada. Si el nombre de la columna del tablero coincide con un estado del estándar («En espera», «En revisión»…), manda la columna.
- **Prioridad:** se siguen enviando `high | medium | low`. En pantalla son Máxima (24 h), Media (1 semana) y Baja.
- **Clasificación:** viaja como **primera etiqueta** (`error`, `mejora`, `acceso`, `duda`), porque el IS no acepta campos extra. Si el IS añade un campo propio, lo cambiamos.
- **Contexto:** la descripción termina con `Enviada desde REAB vX.Y.Z · Pantalla: … · (ruta)`.
- **Auditor:** puede crear solicitudes (el front ya no las bloquea); el backend debe permitirle `POST /support-requests`.

## Incidencias automáticas (estándar del departamento)
Cuando el sistema falla, el front crea la incidencia solo y le dice al usuario su número. Falta el endpoint en el backend; mientras responda 404 el front no envía nada más en esa sesión y el usuario ve el aviso de error de siempre.

**`POST /support-requests/incidents`** (Bearer del usuario; también para el Auditor). El front lo llama en tres casos:
- `kind: "api"`: una llamada a la API de REAB o a la general respondió 5xx.
- `kind: "codigo"`: error de JavaScript sin capturar (por ejemplo, al pulsar un botón).
- `kind: "pantalla"`: una pantalla dejó de dibujarse (se muestra un aviso en vez de la página en blanco).

Cuerpo (nunca lleva datos de formularios, cuerpos de petición ni tokens):
```json
{ "fingerprint": "a1b2c3d4", "kind": "api", "message": "INTERNAL", "status": 500, "method": "GET",
  "endpoint": "/purchase-orders/:id", "api": "reab", "request_id": "…", "stack": "… (≤4000)",
  "route": "/procurement/PurchaseOrderDetail", "version": "3.0.0", "user_agent": "…", "occurred_at": "2026-12-03T15:00:00Z" }
```
Respuesta: `{ "data": { "number": 123, "grouped": false } }`. `number` es el que ve el usuario («Incidencia #123»).

Lo que debe hacer el backend:
- Crear la solicitud en el IS asignada al **técnico de guardia del día**, con usuario, sistema `api-reab`, versión, ruta y el resto del cuerpo.
- **Agrupar por `fingerprint`:** si ya hay una incidencia abierta con la misma huella en los últimos minutos, no crear otra; sumar la repetición (y cerrar las repetidas como duplicadas, según el estándar) y devolver su número con `grouped: true`. Así se agrupa entre usuarios.
- El front ya evita repetir: la misma huella va una vez cada 10 min por pestaña, y como mucho 10 incidencias distintas cada 10 min.
- Sus propios 5xx los puede seguir reportando a `/failures` del IS (sección anterior); conviene que use la misma lógica de agrupación.
