# Despliegue con Docker + Cloudflare Tunnel

La app es estática (nginx dentro de Docker). `cloudflared` publica el puerto local en una URL HTTPS sin abrir puertos en el router.

## 1. Requisitos en el servidor
- Docker + Docker Compose v2, Git.
- Una cuenta de Cloudflare (para URL propia: un dominio en Cloudflare; para una prueba rápida no hace falta).
- ≥ 4 GB de RAM libres durante el build (Vite reserva 4 GB de heap).

## 2. Descargar y configurar
```bash
git clone https://github.com/informaticoelineas5-ops/Reabastecimiento.git
cd Reabastecimiento          # rama main
cat > .env <<'EOF'
VITE_SERVICE_KEY=<clave de servicio>
WEB_PORT=8080
EOF
chmod 600 .env
```
`.env` no se sube a git. Las variables `VITE_*` se **incrustan al compilar**: si cambian, hay que reconstruir.

## 3. Construir y arrancar
```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps      # debe decir (healthy)
curl -I http://localhost:8080
```

## 4. Exponer con cloudflared

### Opción A — prueba rápida (URL temporal `*.trycloudflare.com`)
```bash
docker run --rm --network host cloudflare/cloudflared:latest tunnel --url http://localhost:8080
```
Imprime la URL; cambia en cada arranque.

### Opción B — URL fija con tu dominio (recomendada)
1. Cloudflare Zero Trust → Networks → Tunnels → *Create a tunnel* (Cloudflared) → copia el **token**.
2. Pestaña *Public Hostname*: `reab.tudominio.com` → Service `HTTP` → `localhost:8080`.
3. Arranca el conector como servicio:
```bash
docker run -d --name cloudflared --restart always --network host \
  cloudflare/cloudflared:latest tunnel --no-autoupdate run --token <TOKEN>
```
(Alternativa sin Docker: `sudo cloudflared service install <TOKEN>`.)

Con `--network host`, `localhost:8080` es el nginx del contenedor. Si el puerto `WEB_PORT` es otro, usa ese.

## 5. Paso imprescindible: permitir el origen en el login
El servidor de identidad (`apiauth.mercadoelineas.com`) rechaza orígenes desconocidos (`CSRF_BLOCKED`, «Origen no permitido»). Pide al backend que añada `https://reab.tudominio.com` a los orígenes permitidos del sistema `api-reab`. Sin esto el login falla, y la API REAB/general puede requerir lo mismo para CORS.

## 6. Actualizar a una versión nueva
```bash
git pull origin main
docker compose -f docker-compose.prod.yml up -d --build --force-recreate
```
No hay que tocar el túnel.

## 7. Operación
```bash
docker compose -f docker-compose.prod.yml logs -f web
docker logs -f cloudflared
docker compose -f docker-compose.prod.yml down      # parar la app
```

## Seguridad
- La clave `VITE_SERVICE_KEY` queda visible en el bundle JS (riesgo aceptado). Con la URL pública, cualquiera puede verla: valora poner **Cloudflare Access** (Zero Trust → Access → Applications) delante de la URL para limitar quién llega.
- El contenedor corre sin root, con sistema de archivos de solo lectura.
- No pegues credenciales en chats ni en el repositorio.
