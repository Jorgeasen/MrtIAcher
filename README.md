# MrtIAcher

[![CI](https://github.com/Jorgeasen/MrtIAcher/actions/workflows/ci.yml/badge.svg)](https://github.com/Jorgeasen/MrtIAcher/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

PWA para practicar los exámenes de inglés B1 y B2 de la EOI de Andalucía: reading, listening, writing, mediación, speaking y vocabulario, con simulacros y seguimiento del progreso.

> **Estado: en construcción.** Actualmente se está montando la base del proyecto (hito 1).

## Demo

https://jorgeasen.github.io/MrtIAcher/

## Capturas

<!-- TODO: añadir capturas de pantalla cuando haya interfaz -->

_Pendiente._

## Stack

React 19, TypeScript (strict), Vite, Tailwind CSS, React Router, Dexie/IndexedDB, i18next, vite-plugin-pwa, Vitest + Testing Library, Playwright, ESLint, Prettier, pnpm, GitHub Actions/Pages.

## Desarrollo

Requiere Node 24 o superior y pnpm.

```sh
pnpm install
pnpm dev        # servidor de desarrollo
pnpm test      # tests unitarios
pnpm exec playwright install chromium   # solo la primera vez
pnpm e2e       # tests extremo a extremo
pnpm build     # compilación de producción
pnpm preview   # sirve la compilación
```

## Documentación

Documento de diseño: [docs/superpowers/specs/2026-12-01-mrtiacher-design.md](docs/superpowers/specs/2026-12-01-mrtiacher-design.md)

## Licencia

[MIT](LICENSE)
