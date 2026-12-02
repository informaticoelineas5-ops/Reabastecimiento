# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Comerciales de compras, supervisores, analistas, personal de inventario, cardistas, revisores y auditores de Mercado Elíneas. Trabajan en escritorio con pantalla ancha, en jornadas largas sobre tablas, filtros y fichas de producto. Idioma de la interfaz: español. Hay reuniones periódicas (dos por semana) con los comerciales para ajustar el sistema a su proceso real.

## Product Purpose
REAB es el sistema de Reabastecimiento: ayuda a decidir qué reabastecer (índices de venta, cobertura, estado de existencias), comparar ofertas de proveedores, armar la propuesta y seguir el pedido (Borrador → Revisión → Confirmado → Pagado → En tránsito → Recibido). El flujo se está ampliando hacia el proceso real de los comerciales (cartera de proveedores, ofertas, pagos, embarques), y la interfaz pasa a ser un panel de gestión grande.

## Operating Context
Usan datos de varias APIs (Elíneas, REAB, autenticación) y trabajan en paralelo con un Google Sheet de comerciales y grupos de chat. El cálculo pesado se delega al backend; el cliente solo carga y muestra. El módulo de Bodegones/FF queda fuera del rediseño por ahora.

## Capabilities and Constraints
SPA React + Vite, shadcn/ui, Tailwind, TanStack Query, HashRouter, desplegada a mano en Hostinger. Roles: admin, supervisor, comercial, analista, revisor, inventario, cardista, auditor (solo lectura). Modo claro y oscuro obligatorios y ambos importantes: toda pieza se verifica en los dos.

## Brand Commitments
Se conservan la marca y el logo actuales: azul como color primario (favicon y logo con degradado azul→verde) y verde como acento secundario.

## Product Principles
1. La rapidez de lectura gana a la decoración: tablas y números primero.
2. Un solo lenguaje visual y de movimiento en todas las pantallas.
3. El color de estado (bien, mal, aviso) significa siempre lo mismo.
4. Lo que se calcula, se calcula en el servidor; la interfaz solo lo muestra.
