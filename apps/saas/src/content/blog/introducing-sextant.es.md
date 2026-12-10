---
title: "Presentamos Sextant: plantilla SaaS nativa para Cloudflare"
date: "2026-11-14"
excerpt: "Un repositorio, dos Workers desacoplados y toda la arquitectura lista para produccion. TanStack Start + Hono para tu SaaS y Astro para SEO/GEO bajo licencia MIT."
author: "Sextant Team"
slug: "introducing-sextant"
locale: "es"
tags: ["announcement", "release"]
---

Sextant es una plantilla de codigo abierto con licencia MIT para construir una aplicacion SaaS y un sitio independiente de contenido SEO/GEO sobre Cloudflare Workers. La creacion guiada de proyectos y la configuracion publica compartida permiten lanzar un producto con rapidez manteniendo su identidad de marca, base de datos y credenciales totalmente aisladas.

## Que incluye

- **Cuentas** — Better Auth con correo/contrasena, enlace magico sin contrasena, OAuth opcional con Google y GitHub, verificacion de correo, avatares y consola de administracion.
- **Facturacion y Creditos** — Integracion nativa con Stripe (incluyendo codigos promocionales y facturas fiscales) y con Creem como Merchant of Record, webhooks firmados y un libro mayor de creditos enteros.
- **Datos y Almacenamiento** — Adaptadores `AppStore` tipados para Cloudflare D1 o PostgreSQL (via Hyperdrive), ademas de almacenamiento privado en R2 con cuotas por plan.
- **Espacio Workers AI** — Chat multiturno en streaming SSE y tareas duraderas con reserva atomica de creditos para resumen, traduccion, triaje, voz, generacion de imagenes y busqueda web.
- **Operaciones** — Envio de correo en cola, recuperacion programada por Cron, endpoints de disponibilidad y actualizaciones revisadas de plantilla (`pnpm project:update`).

## Crea un proyecto local

Con Node 22.23.4+, Git y pnpm 12.16.1 instalados, ejecuta:

```bash
pnpm create sextant my-saas --yes
cd my-saas
pnpm doctor
pnpm dev:saas
```

Ejecuta `pnpm dev:content` en una segunda terminal para previsualizar el sitio editorial Astro. El creador instala dependencias, aplica migraciones locales en D1, genera un secreto de autenticacion y configura el buzon de correo local sin requerir cuentas en la nube para empezar.
