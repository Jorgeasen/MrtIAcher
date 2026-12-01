# MrtIAcher: convenciones del repo

PWA (React 19 + TypeScript + Vite) para practicar los exámenes B1/B2 de la EOI de Andalucía. Diseño completo en `docs/superpowers/specs/2026-12-01-mrtiacher-design.md`.

## Convenciones

- TypeScript en modo strict; `@typescript-eslint/no-explicit-any` es `error`.
- Vite con `base: '/MrtIAcher/'`. Diseño mobile-first.
- Gestor de paquetes: pnpm (campo `packageManager` en `package.json`). Node >= 24.
- Tests unitarios junto al código (`*.test.ts(x)`); tests e2e en `e2e/`.
- Licencia MIT.
- Sin direcciones de correo en el repo.

## Estructura de carpetas (spec 7.3)

```
content/                 # contenido como código (JSON), validado por Zod
  exam-specs/            # formato oficial por nivel
  b1/{reading,listening,writing,speaking,mediation,vocab}/
  b2/...
  rubrics/
docs/
  exam-format/           # investigación del formato andaluz
  superpowers/specs/     # documentos de diseño
src/
  domain/                # tipos, corrección, puntuación, FSRS (sin React)
  content/               # carga y validación del contenido
  data/                  # interfaces de repositorio e implementación Dexie
  speech/                # Web Speech API y MediaRecorder
  conversation/          # interfaz ConversationPartner e implementaciones
  prompts/               # paquetes de corrección y pases de examinador
  features/              # pantallas por módulo
  ui/                    # componentes compartidos
scripts/validate-content.ts
```

Estas carpetas se crean según se necesitan, no por adelantado.

## Contenido

El contenido de los ejercicios vive en `content/` como JSON y se valida con esquemas Zod (hito 3). No se incrusta contenido en el código de `src/`.

## Ramas y commits

- Trabajo en ramas (`feat/...`, `content/<lote>`, `chore/...`); no se trabaja directamente en `main`.
- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`).

## Verificación

Antes de commitear:

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm format:check
```
