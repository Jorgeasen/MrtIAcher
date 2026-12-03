# Rediseño visual: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar a la app la identidad visual elegida (cabecera cobalto con azulejo, serifa en los títulos, un color por destreza), un Inicio útil, navegación de 5 destinos con barra inferior y nombre y fecha del examen en Ajustes, sin cambiar el comportamiento.

**Architecture:** Tokens en el `@theme` de Tailwind v4 (`src/index.css`) y un puñado de piezas en `src/ui/`. Todas las pantallas pasan a usarlas. Las fuentes se sirven desde la app con `@fontsource` y quedan precacheadas.

**Tech Stack:** el existente, más `@fontsource/young-serif`, `@fontsource/archivo` y `@fontsource/archivo-narrow` (OFL).

**Spec:** `docs/superpowers/specs/2026-12-03-visual-redesign-design.md`. Maquetas de referencia, no versionadas: `.superpowers/brainstorm/1911-1796320601/content/hibrido.html` y `pantallas-v2.html`.

**PRs** (los fusiona Jorge; cada uno con `Closes #N` de sus issues):

| Tasks | Rama | PR |
|---|---|---|
| 1–3 | `feat/redesign-foundation` (incluye spec y plan) | `feat: visual redesign foundation and navigation` |
| 4–5 | `feat/redesign-home` | `feat: new home and exam date settings` |
| 6–8 | `feat/redesign-screens` | `feat: apply the redesign to every screen` |

## Global Constraints

- `CLAUDE.md` íntegro:
  - TS strict sin `any`; `src/domain/` puro; la UI sin Dexie;
  - textos visibles solo por i18n en/es (cada clave en los dos archivos);
  - sin scroll horizontal a 360 px;
  - Conventional Commits; verificación completa antes de cada PR.
- **Sin cambios de comportamiento.** Solo cambian el aspecto, la navegación (5 destinos), `/practice`, el Inicio y los dos ajustes nuevos.
- **Tokens (valores exactos):**

  | Token | Valor |
  |---|---|
  | `cobalt` | `#123c8c` |
  | `ink` | `#0f2340` |
  | `saffron` | `#f2b632` |
  | `canvas` | `#f6f8fb` |
  | `surface` | `#ffffff` |
  | `line` | `#e3e9f3` |

  Fondos de destreza: reading `#ffd3bf`, listening `#bfe6ea`, writing `#ffe7a3`, speaking `#d3efcc`, mediation `#e3d8fb`. Los acentos de destreza los elige la Task 1, con contraste ≥ 4,5:1 sobre blanco.
- **Fuentes:**
  - Young Serif: h1 y saludo.
  - Archivo 400/600/800: texto.
  - Archivo Narrow 600/700: nombres de destreza.
  - Solo los subconjuntos `latin` y `latin-ext`. Nada desde CDN.
- **Accesibilidad:** contraste AA; foco visible (`focus-visible` con anillo `cobalt`); `prefers-reduced-motion` respetado; el estado activo no se indica solo con color.
- **Prohibido:** etiquetas en MAYÚSCULAS, degradados de adorno, la misma sombra gris en todas las tarjetas, `→` añadido a botones, numeración decorativa. El azulejo solo va en la cabecera grande.
- **Destinos de la barra** (i18n `nav.*`):
  - Inicio `/`
  - Practicar `/practice`
  - Palabras `/vocabulary`
  - Simulacro `/mock`
  - Progreso `/progress`

  Ajustes es un icono enlazado a `/settings`, con nombre accesible `nav.settings`.
- `theme_color` del manifiesto: `#123c8c`.
- `pnpm check:pwa` sigue en verde.

## Review Focus

1. **iPhone con barra inferior fija:** el último botón de una pantalla larga (por ejemplo «Comprobar respuestas») no queda tapado por la barra ni por el indicador de inicio. El contenido lleva `padding-bottom` de alto de barra más `env(safe-area-inset-bottom)`. Lo fija un e2e a 360 × 740 en la Task 3: hacer scroll al final de una tarea y comprobar que el botón principal es clicable.
2. **Teclado en el móvil:** al escribir en writing o en la tarjeta de producir de vocabulario, la barra fija no tapa el campo. La barra se oculta mientras un `input` o un `textarea` tienen el foco en pantallas `< md`. Lo fija un test de componente en la Task 3.
3. **Fecha del examen en el límite del día:** con el examen mañana y la hora a las 23:30, debe decir «Te queda 1 día»; el mismo día, «El examen es hoy»; una fecha pasada no muestra nada. Debe funcionar igual con el cambio de horario de verano. Lo fijan tests de `daysUntil` en la Task 5.
4. **Copia de seguridad con nombre o fecha:** importar en un dispositivo vacío los rellena; importar sobre uno que ya los tiene no los pisa; un valor inválido en el archivo se descarta. Lo fijan tests de `mergeBackup` en la Task 4.
5. **Destino activo en rutas profundas:** en `/reading/practice/x`, `/speaking/section` o `/mediation`, la barra marca Practicar; en `/mock/abc/step/2`, marca Simulacro. Lo fija un test de `activeNav` en la Task 3.

---

### Task 1: Tokens, fuentes y piezas comunes

**Files:**
- Modify: `package.json` (`@fontsource/young-serif`, `@fontsource/archivo`, `@fontsource/archivo-narrow`), `src/index.css`, `src/app/bootstrap.tsx` (imports de fuentes), `vite.config.ts` (`themeColor`), `src/features/settings/SettingsPage.tsx` y `README.md` (una línea de créditos de las fuentes, OFL; i18n `settings.creditsFonts`)
- Create: `src/ui/skills.ts`, `src/ui/Button.tsx`, `src/ui/PageHeader.tsx`, `src/ui/MarkBar.tsx`, `src/ui/Chip.tsx`, `src/ui/Card.tsx`, `src/ui/icons.tsx` y sus `*.test.tsx`

**Interfaces (produce):**
- `src/index.css` `@theme`: `--color-cobalt`, `--color-ink`, `--color-saffron`, `--color-canvas`, `--color-surface`, `--color-line`, `--color-skill-{reading|listening|writing|speaking|mediation}` (fondo) y `--color-skill-{…}-accent`, `--font-serif` (Young Serif), `--font-sans` (Archivo), `--font-narrow` (Archivo Narrow). Clase `.azulejo` con el patrón de la maqueta.
- `skillTheme(activity: Activity): { bg: string; accent: string; strip: string }`: clases de Tailwind por destreza.
- `buttonClass(variant: 'primary' | 'secondary' | 'quiet', size?: 'md' | 'sm'): string`.
  - `primary`: fondo `saffron`, texto `ink`, 800.
  - `secondary`: `surface` con borde `line`.
  - `quiet`: enlace.
- `<Button variant size …buttonProps />`, que usa `buttonClass`.
- `<PageHeader variant="hero" | "compact" title={string} subtitle?={ReactNode} skill?={Activity | 'vocabulary' | 'mock'} crumb?={string} chips?={string[]} />`:
  - `hero`: cobalto con azulejo, marca, nivel y Ajustes.
  - `compact`: blanco con título en serifa e icono de Ajustes.
  - `skill`: añade la franja de 6 px.

  Renderiza un único `<h1>`.
- `<MarkBar mark={number | 'pending' | null} min={number} />`: barra de 0 a 10 con la marca del mínimo y `aria-label` traducido.
- `<Chip>`, `<Card>` (`surface`, radio y sombra suaves solo en tarjetas elevadas). Iconos SVG en línea: `IconHome`, `IconPractice`, `IconWords`, `IconMock`, `IconProgress`, `IconSettings`.

- [ ] **Step 1:** Escribir tests que fallen:
  - `skillTheme` devuelve las clases de cada destreza.
  - `buttonClass('primary')` contiene `bg-saffron` y `text-ink`.
  - `PageHeader` en `hero` y en `compact` muestra un único `h1` con el título y un enlace «Settings» a `/settings`.
  - `MarkBar` con `mark=6.2` y `min=5` tiene el `aria-label` «6.2 out of 10, pass mark 5» (es: «6,2 de 10, aprobado en 5»).
  - `MarkBar` con `'pending'` muestra «pending».
- [ ] **Step 2:** Implementar los tokens, las fuentes (solo `latin` y `latin-ext`, con los pesos de las Global Constraints) y las piezas. Añadir las claves i18n en/es.
- [ ] **Step 3:** Pasar `pnpm test` en `src/ui` y `pnpm build && pnpm check:pwa`. Comprobar que las fuentes `.woff2` están precacheadas y anotar en el informe cuánto crece el precache.
- [ ] **Step 4:** Hacer commit (`feat: design tokens, fonts and shared UI pieces`).

### Task 2: Pantalla Practicar

**Files:**
- Create: `src/features/practice-hub/PracticeHub.tsx`, `PracticeHub.test.tsx`
- Modify: `src/app/App.tsx` (ruta `practice`), i18n (`practiceHub.*`)

**Interfaces:**
- Consume: `PageHeader`, `skillTheme` (Task 1).
- Produce: ruta `/practice`.

- [ ] **Step 1:** Test que falla: `/practice` muestra un `h1` «Practice», cinco enlaces (Reading → `/reading`, Listening → `/listening`, Writing → `/writing`, Speaking → `/speaking`, Mediation → `/mediation`) y una línea descriptiva bajo cada uno (claves `practiceHub.{activity}`).
- [ ] **Step 2:** Implementar la pantalla con `PageHeader variant="hero"` y una fila por destreza con su fondo `skillTheme`, sin rejilla de tarjetas idénticas. Las descripciones en español: «Tres partes con textos de opinión y divulgación», «Tres partes con audio», «Producción y mediación escrita», «Monólogo y diálogo», «Mediación oral a partir de una infografía». Ajustar la redacción en inglés.
- [ ] **Step 3:** Pasar los tests y hacer commit (`feat: practice hub`).

### Task 3: Navegación de 5 destinos

**Files:**
- Modify: `src/app/routes.tsx`, `src/app/AppLayout.tsx`, `AppLayout.test.tsx`, `e2e/navigation.spec.ts`, `e2e/settings.spec.ts` y cualquier e2e que pulse enlaces de la navegación eliminados
- Create: `src/app/activeNav.ts`, `activeNav.test.ts`

**Interfaces:**
- Produce:
  - `NAV_ITEMS`: los 5 destinos.
  - `activeNav(pathname: string): NavItem['path']`:
    - `/reading`, `/listening`, `/writing`, `/speaking`, `/mediation` y sus subrutas → `/practice`;
    - `/mock…` → `/mock`;
    - `/vocabulary…` → `/vocabulary`;
    - `/progress` → `/progress`;
    - `/settings` → ninguno (`''`);
    - el resto → `/`.

- [ ] **Step 1:** Tests que fallen:
  - `activeNav` para las rutas del Review Focus 5.
  - `AppLayout`: la navegación «Main navigation» tiene 5 enlaces y el activo lleva `aria-current="page"` según `activeNav`.
  - La barra se oculta (`hidden`) mientras un `textarea` tiene el foco en `< md` (Review Focus 2). Se simula con un `matchMedia` falso.
- [ ] **Step 2:** Implementar:
  - Barra inferior fija en el móvil, con icono y texto y `padding-bottom: env(safe-area-inset-bottom)`.
  - Barra lateral en `md+` con los mismos 5 destinos y Ajustes.
  - `<main>` con `padding-bottom` del alto de la barra más el *safe area*.
  - Fondo `canvas`.
  - Quitar la cabecera vieja: la cabecera de cada página pasa a ser su `PageHeader`.
  - Mientras una pantalla no esté migrada, el `AppLayout` no pone título propio.
- [ ] **Step 3:** Actualizar los e2e. En `navigation.spec.ts`, el *deep link* a `#/progress` sigue marcando «Progress» como activo. Añadir:
  - un test de que `#/reading` marca «Practice»;
  - un test a 360 × 740 que abre una tarea de reading, hace scroll al final y pulsa el botón principal (Review Focus 1).

  Añadir `#/practice` a la lista de rutas sin scroll horizontal.
- [ ] **Step 4:** Pasar la verificación completa, hacer commit (`feat: five-destination navigation with a bottom bar`) y abrir el PR 1.

### Task 4: Nombre y fecha del examen en Ajustes

Rama `feat/redesign-home`, desde `main` tras fusionar el PR 1.

**Files:**
- Modify: `src/data/settings.ts`, `src/domain/backup/merge.ts`, `merge.test.ts`, `src/features/settings/SettingsPage.tsx`, `SettingsPage.test.tsx`, i18n, y los tests de contrato o de settings que validan su forma
- Si los ajustes se guardan como un objeto en Dexie, no hay versión nueva. Si no, se añade `version(N+1)` con su test de migración (ver `CLAUDE.md`).

**Interfaces:**
- Produce: `Settings.displayName?: string` (recortado, 1–40 caracteres) y `Settings.examDate?: string` (`YYYY-MM-DD` válida). `sanitizeSettings` descarta los valores inválidos y la cadena vacía.

- [ ] **Step 1:** Tests que fallen:
  - `sanitizeSettings`: acepta `'  Jorge '` y lo guarda como `'Jorge'`; descarta `''`, 41 caracteres, `'2027-02-30'` y `'tomorrow'`.
  - `mergeBackup` (Review Focus 4):
    - si el local no tiene nombre ni fecha y el archivo sí, se toman los del archivo y la cuenta de ajustes actualizados es 1;
    - si el local los tiene, se conservan;
    - si el archivo trae valores inválidos, se ignoran.
  - `SettingsPage`: los campos «Your name» y «Exam date» (`input type="date"`) guardan y borran el valor, y el texto de ayuda dice que son opcionales y no salen del dispositivo.
- [ ] **Step 2:** Implementar. La regla nueva de `mergeSettings` es rellenar solo lo vacío. Claves i18n en/es: `settings.displayName`, `settings.examDate`, `settings.personalHint`.
- [ ] **Step 3:** Pasar los tests y hacer commit (`feat: name and exam date settings`).

### Task 5: Nuevo Inicio

**Files:**
- Create: `src/domain/calendar.ts` (puro), `calendar.test.ts`, `src/features/home/useHomeView.ts`, `useHomeView.test.tsx`, `src/features/home/TodayCard.tsx`, `src/features/home/SkillGrid.tsx`
- Modify: `src/features/home/HomePage.tsx`, `HomePage.test.tsx`, i18n (`home.*`), `e2e/navigation.spec.ts` (el `h1` del Inicio ya no es «MrtIAcher»), y añadir `e2e/home.spec.ts`

**Interfaces:**
- Produce (dominio, puro):
  - `greetingKey(hour: number): 'morning' | 'afternoon' | 'evening'`: `[6,14)` → `morning`, `[14,21)` → `afternoon`, el resto → `evening`.
  - `daysUntil(isoDate: string, now: Date): number | null`: días naturales locales; `null` si la fecha ya pasó o no es válida.
- Produce (UI): `useHomeView()` devuelve `{ phase:'loading' } | { phase:'error', retry } | { phase:'ready', name?, daysLeft: number|null, dueCount: number|undefined, focus: {kind:'low'|'pending', activity} | 'all-good' | 'no-data', lastMock: {status:'completed', id, passed: boolean|'pending'} | {status:'in-progress', id} | null, marks: Record<Activity, number|'pending'|null>, minPerActivity: number }`.
  - Reutiliza `useProgress` y `holdingBack`.
  - Reutiliza `repos.mockExams.listRecent(n, level)`, saltando los abandonados.
- Consume: `PageHeader hero`, `MarkBar`, `Button`, `skillTheme` (Task 1).

- [ ] **Step 1:** Tests que fallen.
  - `greetingKey` en los bordes 5, 6, 13, 14, 20, 21.
  - `daysUntil` (Review Focus 3):
    - mañana a las 23:30 → 1;
    - hoy → 0;
    - ayer → `null`;
    - una fecha al otro lado del cambio de horario de marzo → número correcto de días;
    - `'bad'` → `null`.
  - `HomePage`:
    - con nombre y fecha, el `h1` dice «Good afternoon, Jorge» (con la hora fijada) y la línea «12 days until your exam» o «Your exam is today»;
    - sin nombre, «Good afternoon»;
    - sin fecha, no hay línea;
    - «Para hoy» con 14 pendientes tiene un enlace «Review» a `/vocabulary`, y con 0 dice que no hay nada pendiente;
    - los 4 casos de `focus` del spec §7;
    - último simulacro en curso → enlace a continuarlo; terminado → resultado; ninguno → «Start a mock exam»;
    - `SkillGrid` muestra 5 destrezas con su `MarkBar`, con la de mediación a dos columnas.
  - e2e `home.spec.ts`: con un perfil vacío, el Inicio muestra el saludo, «Para hoy» y las 5 destrezas a 360 px sin scroll horizontal.
- [ ] **Step 2:** Implementar según el spec §5.4 y §7: cabecera `hero` con saludo en serifa, tarjeta «Para hoy» montada sobre la cabecera y rejilla de destrezas. Estados de carga y error con `LoadError`.
- [ ] **Step 3:** Pasar la verificación completa, hacer commit (`feat: new home page`) y abrir el PR 2.

### Task 6: Migrar las pantallas de tarea y sección (reading y listening)

Rama `feat/redesign-screens`, desde `main` tras fusionar el PR 2.

**Files:** `src/features/activity/*`, `src/features/practice/*`, `src/features/tasks/*`, `src/features/section/*`, `src/features/listening/PracticePlayer.tsx`, y sus tests donde cambien los nombres accesibles (deberían cambiar poco).

- [ ] **Step 1:** Cada pantalla de esta área usa:
  - `PageHeader`: `compact` en las listas y `compact` con `skill`, `crumb` y `chips` en las tareas;
  - `Button` y `buttonClass` en lugar de las cadenas `bg-indigo-600…` y `border-slate-300…`;
  - `Card` para el texto y las preguntas;
  - colores de token en lugar de `slate-*` e `indigo-*`.

  Errores, avisos y aciertos usan tonos AA coherentes con la paleta.
- [ ] **Step 2:** Pasar los tests y la parte de e2e de práctica y sección, y hacer commit (`refactor: apply the redesign to reading and listening screens`).

### Task 7: Migrar writing, speaking y mediación

**Files:** `src/features/writing/*`, `src/features/speaking/*`, `src/features/mediation/*`, `src/features/grading/*`.

- [ ] **Step 1:** Mismo criterio que en la Task 6. `SpeakingCard` e `InfographicCard` usan `Card` y la franja de destreza.
- [ ] **Step 2:** Pasar los tests y hacer commit (`refactor: apply the redesign to writing, speaking and mediation`).

### Task 8: Migrar vocabulario, simulacro, progreso, ajustes y piezas sueltas, más la barrera anti-regresión

**Files:**
- Modify: `src/features/vocabulary/*`, `src/features/mock/*`, `src/features/progress/*`, `src/features/settings/*`, `src/ui/LoadError.tsx`, `StorageWarning.tsx`, `UpdatePrompt.tsx`, `README.md` (sección «Capturas» con 3 capturas)
- Create: `src/ui/legacyColors.test.ts`, `docs/screenshots/*.png`

- [ ] **Step 1:** Test que falla: `legacyColors.test.ts` recorre `src/**/*.tsx` (sin tests) y falla si encuentra `indigo-` o `slate-`. Mensaje: el archivo y la clase.
- [ ] **Step 2:** Migrar el resto con el mismo criterio:
  - `MarkChart` y `StreakCalendar` usan `cobalt` y los colores de destreza;
  - `EstimateCard` usa `MarkBar`;
  - las tarjetas de vocabulario usan el acento `cobalt`;
  - `MockStepPage` y `MockStepScreen` llevan la franja `cobalt`.
- [ ] **Step 3:** Capturas: un script de Playwright, o capturas a mano con `pnpm preview`, del Inicio, Practicar y una tarea de reading a 390 × 844, guardadas en `docs/screenshots/`. En el README, sustituir «_Pendiente._» por las tres imágenes con texto alternativo.
- [ ] **Step 4:** Verificación completa, incluido un repaso visual a 360 px de las rutas de `navigation.spec.ts`. Hacer commit (`refactor: apply the redesign to the remaining screens`) y abrir el PR 3.
