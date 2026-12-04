# syntax=docker/dockerfile:1

# ---- Base: Node LTS ----
FROM node:lts-alpine AS base
WORKDIR /app

# ---- Desarrollo: Vite con recarga en caliente ----
FROM base AS dev
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]

# ---- Compilación (las variables VITE_ se incrustan aquí, no al arrancar) ----
FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SERVICE_KEY=""
ARG VITE_EXT_SUPABASE_URL=""
ARG VITE_EXT_SUPABASE_ANON_KEY=""
ENV VITE_SERVICE_KEY=$VITE_SERVICE_KEY \
    VITE_EXT_SUPABASE_URL=$VITE_EXT_SUPABASE_URL \
    VITE_EXT_SUPABASE_ANON_KEY=$VITE_EXT_SUPABASE_ANON_KEY
# El script ya reserva 4 GB de heap; el contenedor necesita esa RAM libre
RUN npm run build

# ---- Producción: solo archivos estáticos con nginx ----
FROM nginxinc/nginx-unprivileged:stable-alpine AS prod
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
