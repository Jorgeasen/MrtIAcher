# MrtIAcher: repo conventions

PWA (React 19 + TypeScript + Vite) to practise the EOI Andalucía B1/B2 English exams. Full design: `docs/superpowers/specs/2026-12-01-mrtiacher-design.md`.

## Global constraints

- Zero cost: no paid services and no AI calls at runtime.
- TypeScript `strict`; `@typescript-eslint/no-explicit-any` is `error`.
- UI code (`src/features`, `src/app`, `src/ui`) never imports `dexie` or `src/data/dexie/*`; it only uses `useRepositories()`. Enforced by the ESLint `no-restricted-imports` rule.
- `src/domain/` is pure TypeScript: no React, Dexie or browser APIs.
- No visible text outside i18n. UI languages: `en` (default) and `es`; every key must exist in both `src/i18n/locales/*.json` files.
- Router is `HashRouter`; Vite `base` is `/MrtIAcher/`.
- Mobile-first; no horizontal scroll at 360 px width.
- Package manager: pnpm (`packageManager` in `package.json`), Node >= 24.
- Unit tests next to the code (`*.test.ts(x)`); end-to-end tests in `e2e/`.
- MIT licence. No email addresses in the repo.
- Content lives in `content/` as JSON validated with Zod (`pnpm validate:content`); never embed content in `src/`.
- Content layout: `content/exam-specs/<level>.json` and tasks in `content/<level>/<activity>/<id>.json` (e.g. `content/b1/reading/b1-reading-matching-0001.json`); listening audio in `public/content-audio/<level>/<id>.opus`.
- Task ids are unique across the whole repo and follow `<level>-<activity>-<type>-NNNN` (e.g. `b1-reading-matching-0001`, `b2-listening-sentence-completion-0003`); the file name is `<id>.json`. The content catalog keys tasks by bare id and `validate:content` rejects a duplicate naming both files.

## Workflow

- Work on branches (`feat/...`, `content/<batch>`, `chore/...`); never commit to `main`.
- Open a PR and squash-merge. `main` is protected; the required check is `ci`.
- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`).
- Tracking: one GitHub milestone per spec milestone (`M1 · Cimientos` … `M8 · Contenido B1/B2`). When a milestone's plan is written, create **one issue per plan task** in that milestone, labelled with a type (`feature`, `bug`, `documentation`, `content`, `chore`) and an area (`area:infra`, `area:exam-format`, `area:reading`, `area:listening`, `area:writing`, `area:speaking`, `area:mediation`, `area:vocab`, `area:progress`).
- Every PR is assigned to its milestone and its body lists `Closes #N` for each issue it completes.
- Board: GitHub Project "MrtIAcher" (https://github.com/users/Jorgeasen/projects/1), columns `Por hacer` / `En curso` / `Hecho`. Move an issue to `En curso` when work on it starts.

## Verification

Same steps as CI. Run before committing (one-time browser install first: `pnpm exec playwright install chromium`):

```sh
pnpm format:check && pnpm lint && pnpm typecheck && pnpm validate:content && pnpm test && pnpm build && pnpm check:pwa && pnpm e2e
```

## Folder map (spec 7.3)

```
src/
  app/          # App, layout, routes, bootstrap
  content/      # Zod schemas and the content catalog (types, validation, lookup; no content)
  data/         # repository interfaces, memory/ and dexie/ implementations
  domain/       # pure types and logic
  features/     # one folder per screen/module
  i18n/         # i18next setup and locales/{en,es}.json
  test/         # test setup and helpers
  ui/           # shared components
e2e/            # Playwright specs
scripts/        # build/check scripts (check-pwa-build.mjs)
docs/           # spec, plans, exam-format research
```

Content JSON lives in the top-level `content/` folder (`content/exam-specs/`, `content/<level>/<activity>/`); the validator is `scripts/validate-content.ts` (logic in `scripts/lib/validateContent.ts`). Planned, created when needed: `content/` rubrics, `src/speech/`, `src/conversation/`, `src/prompts/`.

## Content and audio workflow

- Listening audio is generated locally (never in CI) with Piper + ffmpeg, installed once by `pnpm setup:piper` into `tools/` (gitignored; Windows only; SHA-256 pinned). Voices and licences: `docs/content/voices.md`; a turn's `voice` is `<model>:<speaker>` (e.g. `en_GB-vctk-medium:p239`).
- After writing or editing a listening script run `pnpm generate:audio` (only tasks whose `scriptHash` no longer matches or whose audio is missing; `--force` redoes all; `--silence <s>` changes the 0.6 s pause). It writes `public/content-audio/<level>/<id>.opus` and updates `audio`, `durationSeconds` and `scriptHash` in the JSON. Commit both.
- Speech rate: Piper `--length_scale` per level and model in the `LENGTH_SCALE` table of `scripts/lib/audioPlan.ts` (higher = slower; tuned for about 140-165 words per minute at B1; B2 is faster, initial values pending calibration). The value is part of `scriptHash`, so after changing it a plain `pnpm generate:audio` regenerates the affected tasks (the `--silence` pause is not hashed: it is a CLI option).
- `pnpm validate:content` also runs `checkCefrLevel` (`scripts/lib/cefrLevel.ts`) on reading texts and listening scripts, blocking when the text is too hard for its level (method and licence of the word list: `docs/content/level-check.md`).
- Lists read `virtual:content-index`, generated at build/dev time from `content/` by `scripts/lib/contentIndex.ts` (validated with `src/content/contentIndexSchema.ts`; not committed). Task and deck bodies load on demand as lazy chunks; `pnpm check:pwa` fails if any task or deck text reaches the entry or modulepreload chunks, or if a chunk is not precached.
- Credits for the voices (CC BY 4.0) and CEFR-J must stay in `README.md`, the docs above and the Settings page.

## Data layer

Adding a repository:

1. Define the interface in `src/data/` and add it to `Repositories` (`src/data/repositories.ts`).
2. Implement it twice: `src/data/memory/` and `src/data/dexie/`.
3. Write a shared contract test (like `settingsRepository.contract.ts`) and run it against both implementations.

Dexie rules:

- Never edit an existing `version(N)` in `src/data/dexie/db.ts`. Add `version(N+1)` (with `.upgrade()` when existing data must change) and a migration test.
- Read-modify-write operations must run inside `db.transaction('rw', ...)`.
