# Hito 1 — Cimientos: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar una PWA vacía pero profesional y publicada en GitHub Pages: tooling, interfaz base con navegación, capa de datos detrás de repositorios, i18n en/es, tests unitarios y de extremo a extremo, y CI/CD con `main` protegida.

**Architecture:** SPA con React 19 + TypeScript strict construida con Vite y servida desde el subpath `/MrtIAcher/` de GitHub Pages, con `HashRouter` para que los enlaces profundos no den 404. La interfaz solo habla con interfaces de repositorio (`Repositories`). Hay dos implementaciones (Dexie/IndexedDB y en memoria) que pasan la misma batería de tests de contrato. El arranque crea los repositorios, lee los ajustes, inicializa i18n y renderiza.

**Tech Stack:** pnpm, Vite 8, React 19, TypeScript, React Router 7 (paquete `react-router`), Tailwind CSS 4 (`@tailwindcss/vite`), vite-plugin-pwa, Dexie 4, i18next + react-i18next, Vitest + Testing Library + jsdom + fake-indexeddb, Playwright, ESLint 10 (flat config) + Prettier, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§5, §6.8, §7.2, §7.3, §8, hito 1 de §9)

**Plans siguientes:** cada hito restante de §9 tendrá su propio plan en `docs/superpowers/plans/` cuando este se haya fusionado.

## Global Constraints

- Coste cero: nada de servicios de pago; nada de llamadas a IA en tiempo de ejecución.
- TypeScript `strict: true`. Nada de `any` explícito (regla de ESLint `@typescript-eslint/no-explicit-any: error`).
- La interfaz de usuario (`src/features`, `src/app`, `src/ui`) **nunca** importa `dexie` ni `src/data/dexie/*`; solo usa `useRepositories()`. Lo hace cumplir la regla `no-restricted-imports` de ESLint.
- `src/domain/` es TypeScript puro: no importa React, Dexie ni APIs del navegador.
- Idiomas de interfaz: `en` (por defecto) y `es`. Ningún texto visible queda fuera de i18n.
- Base de la app: `/MrtIAcher/` (Vite `base`). Router: `HashRouter`.
- Diseño mobile-first; sin scroll horizontal a 360 px de ancho.
- Licencia MIT. Conventional Commits. Todo el trabajo de este plan va en la rama `feat/foundations` y entra en `main` por PR con squash.
- Gestor de paquetes: pnpm (activado con `corepack enable pnpm`; fijar `packageManager` en `package.json`).
- Tests unitarios colocados junto al código (`*.test.ts(x)`); extremo a extremo en `e2e/`.

## Review Focus

1. **IndexedDB no disponible** (ventana privada de Firefox, almacenamiento bloqueado): la app debe arrancar igualmente con repositorios en memoria y avisar de que el progreso no se guardará. Lo cubre la Task 3 (`createRepositories` falls back) y la Task 4 (banner).
2. **Recargar o abrir un enlace profundo** en GitHub Pages (`/MrtIAcher/#/progress`): debe abrir esa pantalla, no un 404. Lo cubre la Task 6 (e2e de enlace directo).
3. **Navegador en un idioma que no es en ni es** (p. ej. `fr-FR`): la interfaz debe salir en inglés. Lo cubre la Task 4 (`resolveInitialLanguage`).
4. **Valor guardado corrupto o desconocido** en ajustes (p. ej. `uiLanguage: 'de'` o `targetLevel: 'C1'` de una versión futura o una importación manual): se debe sanear al valor por defecto sin romper el arranque. Lo cubre la Task 3 (test de contrato de saneado).
5. **Móvil estrecho (360 px):** la navegación no debe provocar scroll horizontal. Lo cubre la Task 6 (e2e con viewport 360).

---

### Task 1: Scaffold del proyecto, tooling y documentos del repo

**Files:**
- Create: `package.json`, `pnpm-lock.yaml`, `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, `.gitattributes`, `.editorconfig`, `.nvmrc`
- Create: `src/main.tsx`, `src/app/App.tsx`, `src/test/setup.ts`
- Create: `README.md`, `LICENSE`, `CLAUDE.md`
- Test: `src/app/App.test.tsx`

**Interfaces:**
- Produces: scripts de `package.json` que usan todas las tareas y el CI: `dev`, `build` (`tsc -b && vite build`), `preview`, `lint` (`eslint .`), `typecheck` (`tsc -b --noEmit`), `test` (`vitest run`), `test:watch`, `format`, `format:check`, `e2e` (se añade en la Task 6).
- Produces: `export function App(): JSX.Element` en `src/app/App.tsx` (las Tasks 2 y 4 lo amplían).

- [ ] **Step 1: Rama y pnpm.** `git checkout -b feat/foundations` y `corepack enable pnpm`. Comprobar con `pnpm --version`, que debe mostrar 10.x o superior.
- [ ] **Step 2: Scaffold.** Generar con `pnpm create vite@latest . --template react-ts` sobre el repo existente, conservando `docs/`. Borrar el contenido de demo (logos, `App.css`, contador). Mover `App` a `src/app/App.tsx` con un `<h1>MrtIAcher</h1>`. En `vite.config.ts`: `base: '/MrtIAcher/'` y el bloque `test` de Vitest (`environment: 'jsdom'`, `setupFiles: ['src/test/setup.ts']`, `globals: false`). Añadir `"packageManager"` y `"engines": { "node": ">=24" }`, y `.nvmrc` con `24`.
- [ ] **Step 3: Tooling.** Instalar `vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event prettier eslint-config-prettier`. ESLint en flat config con typescript-eslint (`recommendedTypeChecked`), react-hooks, react-refresh y `no-explicit-any: error`. En `setup.ts`, importar `@testing-library/jest-dom/vitest`. En `.gitattributes`, `* text=auto eol=lf`.
- [ ] **Step 4: Test que falla** (`src/app/App.test.tsx`):

```tsx
it('renders the app title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { level: 1, name: 'MrtIAcher' })).toBeInTheDocument();
});
```

Ejecutar `pnpm test`. Debe dar FAIL si `App` aún no está en `src/app/` (o PASS si ya se movió en el Step 2; en ese caso, comprobar que falla cambiando temporalmente el texto).
- [ ] **Step 5: Verificar todo.** `pnpm lint && pnpm typecheck && pnpm test && pnpm build` sin errores, y existe `dist/index.html`, que referencia rutas `/MrtIAcher/assets/...`.
- [ ] **Step 6: Documentos.**
  - `LICENSE`: MIT, © 2026 Jorge Asencio.
  - `README.md`: qué es (preparación B1/B2 EOI Andalucía), estado "en construcción", stack, `pnpm install` / `pnpm dev` / `pnpm test`, enlace al spec. Huecos marcados para la demo y las capturas.
  - `CLAUDE.md`: convenciones de este plan (Global Constraints), mapa de carpetas del spec §7.3, ramas y Conventional Commits, comandos de verificación, y la regla de que el contenido va en `content/` validado por Zod (hito 3).
- [ ] **Step 7: Commit.** `git add -A && git commit -m "chore: scaffold Vite React TS app with tooling"`

### Task 2: Tailwind, layout y navegación

**Files:**
- Create: `src/index.css`, `src/app/routes.tsx`, `src/app/AppLayout.tsx`, `src/features/home/HomePage.tsx`, `src/features/placeholder/ComingSoon.tsx`, `src/features/settings/SettingsPage.tsx`
- Modify: `src/app/App.tsx`, `vite.config.ts`
- Test: `src/app/AppLayout.test.tsx`

**Interfaces:**
- Produces: en `src/app/routes.tsx`:

```ts
export interface NavItem { path: string; labelKey: string }
export const NAV_ITEMS: readonly NavItem[]; // en este orden:
// '/' nav.home, '/reading' nav.reading, '/listening' nav.listening, '/writing' nav.writing,
// '/speaking' nav.speaking, '/mediation' nav.mediation, '/vocabulary' nav.vocabulary,
// '/mock-exam' nav.mockExam, '/progress' nav.progress, '/settings' nav.settings
```

- Produces: `App` renderiza `<HashRouter>` con `AppLayout` (cabecera más navegación más `<Outlet/>`). `/` va a `HomePage`, `/settings` a `SettingsPage`, el resto a `ComingSoon` y cualquier ruta desconocida redirige a `/`.
- En esta tarea las etiquetas se muestran usando `labelKey` como texto provisional. La Task 4 las pasa por `t()`.

- [ ] **Step 1: Instalar** `react-router tailwindcss @tailwindcss/vite`. Añadir el plugin a `vite.config.ts` y `@import "tailwindcss";` en `src/index.css`.
- [ ] **Step 2: Tests que fallan** (`AppLayout.test.tsx`, montando `App`):
  - `it('shows one nav link per NAV_ITEMS entry')`: hay `NAV_ITEMS.length` enlaces dentro de `getByRole('navigation')`.
  - `it('navigates to a coming-soon page')`: al hacer clic en el enlace de `/reading` aparece el texto de `ComingSoon`, y en el enlace activo `aria-current="page"`.
  - `it('redirects unknown routes to home')`: con `window.location.hash = '#/nope'` se renderiza `HomePage`.
- [ ] **Step 3: Ejecutar** `pnpm test`. Debe dar FAIL.
- [ ] **Step 4: Implementar** routes, layout y páginas. Navegación: en móvil, barra que hace scroll horizontal dentro de su propio contenedor (`overflow-x-auto`) o menú desplegable, a criterio del implementador, pero la página nunca debe hacer scroll horizontal. En escritorio, barra lateral. Usar `NavLink` para `aria-current`.
- [ ] **Step 5: Ejecutar** `pnpm test && pnpm lint && pnpm typecheck`. Debe dar PASS.
- [ ] **Step 6: Commit.** `feat: add app layout, routes and navigation`

### Task 3: Capa de datos (dominio, repositorios, Dexie y memoria)

**Files:**
- Create: `src/domain/types.ts`, `src/data/settings.ts`, `src/data/repositories.ts`, `src/data/memory/createMemoryRepositories.ts`, `src/data/dexie/db.ts`, `src/data/dexie/createDexieRepositories.ts`, `src/data/createRepositories.ts`, `src/data/RepositoryProvider.tsx`
- Test: `src/data/settingsRepository.contract.ts`, `src/data/memory/createMemoryRepositories.test.ts`, `src/data/dexie/createDexieRepositories.test.ts`, `src/data/createRepositories.test.ts`, `src/domain/types.test.ts`
- Modify: `eslint.config.js` (añadir `no-restricted-imports` para `dexie` y `**/data/dexie/**` en `src/{app,features,ui}/**`)

**Interfaces:**
- Produces: `src/domain/types.ts`:

```ts
export const LEVELS = ['B1', 'B2'] as const;
export type Level = (typeof LEVELS)[number];
export const ACTIVITIES = ['reading', 'listening', 'writing', 'speaking', 'mediation'] as const;
export type Activity = (typeof ACTIVITIES)[number];
export function isLevel(value: unknown): value is Level;
```

- Produces: `src/data/settings.ts`:

```ts
export const UI_LANGUAGES = ['en', 'es'] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];
export interface Settings { uiLanguage: UiLanguage | null; targetLevel: Level } // null = seguir al navegador
export const DEFAULT_SETTINGS: Settings = { uiLanguage: null, targetLevel: 'B1' };
export function sanitizeSettings(raw: unknown): Settings; // campos inválidos o ausentes pasan a DEFAULT_SETTINGS
export interface SettingsRepository {
  get(): Promise<Settings>;
  update(patch: Partial<Settings>): Promise<Settings>; // devuelve el resultado ya saneado
}
```

- Produces: `src/data/repositories.ts`: `export interface Repositories { settings: SettingsRepository }`. Los hitos siguientes añaden campos (attempts, vocab…).
- Produces: `createMemoryRepositories(): Repositories`. Produces: `class MrtIAcherDB extends Dexie` (nombre de BD `'mrtiacher'`, `version(1)` con la tabla `settings: 'id'`, una sola fila con `id = 'singleton'`) y `createDexieRepositories(db: MrtIAcherDB): Repositories`.
- Produces: `createRepositories(): Promise<{ repos: Repositories; persistent: boolean }>`. Abre Dexie y, si `open()` lanza una excepción o `indexedDB` no existe, devuelve memoria con `persistent: false`.
- Produces: `RepositoryProvider({ repos, children })` y `useRepositories(): Repositories`. El hook lanza una excepción si se usa fuera del provider.

- [ ] **Step 1: Instalar** `dexie` y, como dependencia de desarrollo, `fake-indexeddb`.
- [ ] **Step 2: Tests que fallan.** El contrato es `runSettingsRepositoryContract(name: string, makeRepo: () => Promise<SettingsRepository>)` y se invoca desde los tests de memoria y de Dexie (Dexie con `import 'fake-indexeddb/auto'` y una BD con nombre único por test):
  - `get()` en un repo nuevo devuelve `toEqual(DEFAULT_SETTINGS)`.
  - `update({ targetLevel: 'B2' })` y después `get()` devuelve `targetLevel: 'B2'` y `uiLanguage: null`.
  - `update({ uiLanguage: 'es' })` conserva el `targetLevel` previo.
  - Saneado (Review Focus 4): `sanitizeSettings({ uiLanguage: 'de', targetLevel: 'C1' })` devuelve `DEFAULT_SETTINGS`; `sanitizeSettings(null)` devuelve `DEFAULT_SETTINGS`; `sanitizeSettings({ uiLanguage: 'es' })` devuelve `{ uiLanguage: 'es', targetLevel: 'B1' }`. Específico de Dexie: escribir a mano en la tabla `{ id: 'singleton', uiLanguage: 'de', targetLevel: 'C1' }` y comprobar que `get()` devuelve `DEFAULT_SETTINGS`.
  - Persistencia en Dexie: tras `update` con una instancia, una segunda `MrtIAcherDB` con el mismo nombre lee el valor.
  - `createRepositories.test.ts` (Review Focus 1): con `indexedDB` sustituido por `undefined` (o `Dexie.open` simulado para rechazar), el resultado es `{ persistent: false }` y `repos.settings.get()` sigue funcionando.
  - `types.test.ts`: `isLevel('B2') === true`, `isLevel('C1') === false`.
- [ ] **Step 3: Ejecutar** `pnpm test`. Debe dar FAIL.
- [ ] **Step 4: Implementar** según los Interfaces y añadir la regla de ESLint.
- [ ] **Step 5: Ejecutar** `pnpm test && pnpm lint && pnpm typecheck`. Debe dar PASS. Verificar la regla: importar `dexie` temporalmente en `HomePage.tsx` debe hacer fallar `pnpm lint`. Después, revertir.
- [ ] **Step 6: Commit.** `feat: add repository-based data layer with Dexie and memory backends`

### Task 4: i18n, arranque y pantalla de ajustes

**Files:**
- Create: `src/i18n/index.ts`, `src/i18n/resolveInitialLanguage.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/es.json`, `src/app/bootstrap.tsx`, `src/ui/StorageWarning.tsx`
- Modify: `src/main.tsx`, `src/app/App.tsx`, `src/app/AppLayout.tsx`, `src/features/home/HomePage.tsx`, `src/features/placeholder/ComingSoon.tsx`, `src/features/settings/SettingsPage.tsx`
- Test: `src/i18n/resolveInitialLanguage.test.ts`, `src/features/settings/SettingsPage.test.tsx`, `src/i18n/locales.test.ts`

**Interfaces:**
- Consumes: `Repositories`, `Settings`, `UiLanguage`, `useRepositories()` y `createRepositories()` de la Task 3; `NAV_ITEMS` de la Task 2.
- Produces: `resolveInitialLanguage(stored: UiLanguage | null, navigatorLanguages: readonly string[]): UiLanguage`. Si hay un valor guardado, gana. Si no, se toma el primer idioma del navegador cuyo prefijo (`es-ES` pasa a `es`) esté en `UI_LANGUAGES`; si ninguno coincide, `'en'`.
- Produces: `initI18n(lng: UiLanguage): Promise<i18n>`, con los recursos en/es y `fallbackLng: 'en'`.
- Produces: `App({ repos, persistent }: { repos: Repositories; persistent: boolean })`. Envuelve todo en `RepositoryProvider` y muestra `StorageWarning` cuando `persistent === false`.
- Produces: `bootstrap(): Promise<void>` en `src/app/bootstrap.tsx`, que llama `createRepositories`, luego `settings.get()`, luego `resolveInitialLanguage(settings.uiLanguage, navigator.languages)`, luego `initI18n` y por último `createRoot(...).render(<App .../>)`. `main.tsx` solo llama a `bootstrap()`.

- [ ] **Step 1: Instalar** `i18next react-i18next`.
- [ ] **Step 2: Tests que fallan.**
  - `resolveInitialLanguage`: `(null, ['es-ES','en'])` devuelve `'es'`; `(null, ['fr-FR','de'])` devuelve `'en'` (Review Focus 3); `('en', ['es-ES'])` devuelve `'en'`; `(null, [])` devuelve `'en'`.
  - `locales.test.ts`: el conjunto de claves (aplanadas) de `en.json` es igual al de `es.json`, y cada `labelKey` de `NAV_ITEMS` existe en ambos.
  - `SettingsPage.test.tsx` (con `createMemoryRepositories()` e i18n en `en`): al elegir "Español" en el selector de idioma, el encabezado de la página pasa a español y `repos.settings.get()` devuelve `uiLanguage: 'es'`. Al elegir el nivel objetivo `B2`, se persiste `targetLevel: 'B2'`.
  - En `AppLayout.test.tsx`: con `persistent={false}` se ve el aviso de almacenamiento (`role="status"`).
- [ ] **Step 3: Ejecutar** `pnpm test`. Debe dar FAIL.
- [ ] **Step 4: Implementar.** Pasar todos los textos visibles por `t()`, incluidas las etiquetas de navegación. Los ajustes ofrecen idioma (Automatic / English / Español; "Automatic" guarda `null`) y nivel objetivo (B1/B2). Actualizar los tests de la Task 2 para montar `App` con repos en memoria.
- [ ] **Step 5: Ejecutar** `pnpm test && pnpm lint && pnpm typecheck && pnpm build`. Debe dar PASS.
- [ ] **Step 6: Commit.** `feat: add i18n (en/es), bootstrap and settings page`

### Task 5: PWA instalable

**Files:**
- Create: `public/icons/icon.svg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/maskable-512.png`, `scripts/check-pwa-build.mjs`
- Modify: `vite.config.ts`, `index.html`, `package.json`

**Interfaces:**
- Produces: script `check:pwa` (`node scripts/check-pwa-build.mjs`), que el CI ejecuta tras `build`.

- [ ] **Step 1: Instalar** `vite-plugin-pwa`. Configurar `registerType: 'autoUpdate'` y un manifest con `name: 'MrtIAcher'`, `short_name: 'MrtIAcher'`, `description: 'EOI Andalucía B1/B2 English exam practice'`, `start_url: '/MrtIAcher/'`, `scope: '/MrtIAcher/'`, `display: 'standalone'`, `theme_color` y `background_color` a elección y los tres iconos. Workbox con `globPatterns: ['**/*.{js,css,html,svg,png,woff2}']`.
- [ ] **Step 2: Iconos.** Un SVG sencillo (monograma "MI" o similar) y los PNG generados a partir de él (con `@vite-pwa/assets-generator` u otra herramienta equivalente; el implementador decide).
- [ ] **Step 3: Script de verificación que falla.** `check-pwa-build.mjs` sale con código distinto de 0 si en `dist/` falta `manifest.webmanifest` o `sw.js`, o si el manifest no tiene `start_url === '/MrtIAcher/'` y al menos un icono de 512×512. Ejecutar `pnpm build && pnpm check:pwa` antes de configurar el plugin: debe dar FAIL.
- [ ] **Step 4: Ejecutar** `pnpm build && pnpm check:pwa` con el plugin configurado. Debe dar PASS. Comprobación manual: `pnpm preview`, abrir en Chrome y verificar que la pestaña Application muestra el manifest y el service worker activo, y que aparece la opción "Instalar".
- [ ] **Step 5: Commit.** `feat: make the app an installable offline-capable PWA`

### Task 6: Tests de extremo a extremo con Playwright

**Files:**
- Create: `playwright.config.ts`, `e2e/navigation.spec.ts`, `e2e/settings.spec.ts`
- Modify: `package.json` (script `e2e`), `.gitignore` (`test-results/`, `playwright-report/`), `vite.config.ts` (excluir `e2e/` de Vitest)

**Interfaces:**
- Consumes: textos de `en.json`/`es.json` de la Task 4 y paths de `NAV_ITEMS`.
- Produces: script `e2e` (`playwright test`). `webServer` levanta `pnpm build && pnpm preview --port 4173`; `baseURL: 'http://localhost:4173/MrtIAcher/'`. Solo proyecto Chromium (otros navegadores, más adelante).

- [ ] **Step 1: Instalar** `@playwright/test` y ejecutar `pnpm exec playwright install chromium`.
- [ ] **Step 2: Escribir los specs.**
  - `navigation.spec.ts`:
    - `home loads with title`: tiene un `h1` visible.
    - `deep link opens the page` (Review Focus 2): `page.goto('#/progress')` muestra la pantalla de progreso ("coming soon"), no la de inicio.
    - `no horizontal scroll at 360px` (Review Focus 5): con viewport `{ width: 360, height: 740 }`, en `/` y en `#/settings`, se cumple `document.documentElement.scrollWidth <= document.documentElement.clientWidth`.
  - `settings.spec.ts`: `language choice persists across reload`. En ajustes se elige Español, se recarga la página, la navegación sigue en español y "Ajustes" es visible.
- [ ] **Step 3: Ejecutar** `pnpm e2e`. Debe dar PASS. Si algún spec pasa sin haberlo visto fallar, romper temporalmente la condición (por ejemplo, poner `width: 2000px` en un elemento) para confirmar que el test detecta el fallo, y después revertir.
- [ ] **Step 4: Commit.** `test: add Playwright e2e suite`

### Task 7: CI/CD, plantillas y protección de `main`

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/dependabot.yml`, `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/bug_report.md`, `.github/ISSUE_TEMPLATE/feature_request.md`
- Modify: `README.md` (badges de CI y enlace a la demo `https://jorgeasen.github.io/MrtIAcher/`)

**Interfaces:**
- Consumes: scripts `lint`, `typecheck`, `test`, `build`, `check:pwa` y `e2e`.
- Produces: el check requerido se llama **`ci`** (nombre del job), y la protección de rama depende de ese nombre exacto.

- [ ] **Step 1: `ci.yml`.** Se dispara con `pull_request` y con `push` a `main`. Un job `ci` en `ubuntu-latest`: checkout, `pnpm/action-setup`, `actions/setup-node` (Node 24, `cache: pnpm`), `pnpm install --frozen-lockfile`, `format:check`, `lint`, `typecheck`, `test`, `build`, `check:pwa`, `playwright install --with-deps chromium` y `e2e`. Si falla, sube `playwright-report/` como artefacto.
- [ ] **Step 2: `deploy.yml`.** Se dispara con `push` a `main` y con `workflow_dispatch`. Permisos `pages: write`, `id-token: write`. Hace build y después `actions/upload-pages-artifact` (`dist`) y `actions/deploy-pages`. Concurrencia `pages`.
- [ ] **Step 3: Dependabot** semanal para `npm` y `github-actions`, agrupando actualizaciones menores y de parche. Plantillas de PR (resumen, checklist: tests, lint, Conventional Commit, captura si hay cambios de interfaz) y de issues.
- [ ] **Step 4: Abrir la PR.** `git push -u origin feat/foundations` y `gh pr create` con el resumen del hito. Esperar con `gh pr checks --watch` a que el check `ci` quede en verde. Si falla, corregir en la rama hasta que pase.
- [ ] **Step 5: Activar Pages y proteger `main`.** Son acciones sobre la configuración del repo de Jorge: confirmar con él antes de ejecutarlas.
  - Pages con origen GitHub Actions: `gh api -X POST repos/Jorgeasen/MrtIAcher/pages -f build_type=workflow`.
  - Protección de `main`: PR obligatoria, check `ci` requerido y rama actualizada, sin push forzado ni borrado. Se configura con `gh api -X PUT repos/Jorgeasen/MrtIAcher/branches/main/protection` y el JSON correspondiente (`required_status_checks.contexts: ["ci"]`, `strict: true`, `enforce_admins: false`, `required_pull_request_reviews: null`, `restrictions: null`). Como Jorge trabaja solo, no se exigen aprobaciones de revisión.
  - Verificar con `gh api repos/Jorgeasen/MrtIAcher/branches/main/protection` que aparece `ci` en `contexts`.
- [ ] **Step 6: Merge (lo hace Jorge)** con squash desde GitHub. Después, verificar que el workflow `deploy` termina en verde (`gh run list --workflow deploy.yml`) y que `https://jorgeasen.github.io/MrtIAcher/` carga la app y se puede instalar.
