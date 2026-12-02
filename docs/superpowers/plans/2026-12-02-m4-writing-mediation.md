# Hito 4 — Writing y mediación escrita: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Practicar las dos tareas escritas de la PEC (producción y coproducción con mediación integrada) en modo práctica y sección. La corrección se hace en claude.ai con un paquete que prepara la app, y la nota vuelve por un bloque legible o a mano. Incluye la deuda prioritaria de M3 y un primer lote B1.

**Architecture:**
- Los intentos ganan una **corrección externa genérica** (`ExternalGrading` en `src/domain/grading.ts`), reutilizable por el speaking.
- El paquete y el lector del bloque de notas son funciones puras en `src/prompts/`.
- El contenido de writing es una tarea por JSON en `content/<level>/writing/`; la rúbrica, `content/rubrics/<level>.json`. Ambos se validan con Zod.
- Las pantallas siguen el patrón práctica/sección de M3 en `src/features/writing/`.

**Tech Stack:** el existente (React 19, react-router 8, Dexie 4, Zod 4, i18next, vite-plugin-pwa/Workbox, Vitest, Playwright). Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-02-m4-writing-mediation-design.md` (manda), más el spec general y `CLAUDE.md`.

**Tres PRs:**
- **PR A:** Task 1 en `chore/m3-debt` desde `main`. PR `chore: M3 follow-ups (audio versioning, listening resync, bundle split, e2e gaps)`.
- **PR B:** Tasks 2–6 en `feat/writing-mediation` (ya contiene el commit del diseño y este plan). Antes de la PR se rebasa sobre `main` si PR A ya se fusionó. PR `feat: milestone 4 writing and written mediation`.
- **PR C:** Task 7 en `content/b1-writing-01`, creada desde `main` después de fusionar PR B. PR `feat: first B1 writing content batch`.

Todas con el milestone `M4 · Writing y mediación` y `Closes #N` de sus issues. Las fusiona Jorge.

## Global Constraints

- `CLAUDE.md` íntegro: `src/domain/` puro; la UI sin Dexie; todo texto visible de la app por i18n en/es; `HashRouter`; sin scroll horizontal a 360 px; coste cero; Conventional Commits; reglas de la capa de datos.
- **Escala de bandas:** `10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0` (igual que `rubricBands` de `exam-specs`). Ninguna otra nota por criterio es válida.
- **Bandas ancla de la rúbrica:** `10, 8, 6.5, 4, 1, 0` (las oficiales de las hojas de observación 2025/26 y la tabla de mediación de 2023; 0 = juicio único sobre el texto entero). Antes eran `10, 8, 6.5, 5, 2.5, 0`; cambiadas tras la revisión del examinador de la Task 7.
- **Criterios (ids estables):** `task-fulfilment`, `organisation`, `range`, `accuracy`, `interaction`, `phonological-control`, `mediation-task`, `mediation-strategies`. Nombres es oficiales: "Cumplimiento de la tarea", "Organización del texto", "Riqueza y variedad", "Corrección", "Interacción", "Control fonológico", "Cumplimiento de la tarea (mediación)", "Estrategias de mediación".
- **Puntos:** cada tarea escrita /40 (4 criterios × 10); mediación escrita /20 (2 × 10) sobre el texto de la coproducción; nota de writing = `toScaleMark(suma de las dos tareas, 80, passRule)`; con alguna tarea sin corregir, la sección es `'pending'`.
- **Bloque de notas**, formato exacto (una línea por clave, `<criterio>: <banda>`):
  ```
  MRTIACHER-MARKS
  task: <task id>
  <criterion id>: <band>
  END-MARKS
  ```
- **Paquete:** uno por intento (práctica: una tarea; sección: las dos tareas en un solo paquete). Texto en inglés. El feedback de Claude se pide en inglés.
- **Escritura:** `spellcheck={false}`, `autoCorrect="off"`, `autoCapitalize="off"`, `autoComplete="off"` en el área de texto. Autoguardado con rebote de **1000 ms** y vaciado inmediato en `pagehide` y `visibilitychange` → `hidden`.
- **Feedback guardado:** el texto pegado, recortado a **20 000** caracteres.
- Contenido solo en inglés, original; ningún texto ni descriptor copiado de materiales de la Junta.

## Review Focus

1. **Pérdida de texto:** recargar a mitad, agotar el tiempo de la sección o fallar el guardado no debe perder lo escrito; un fallo de guardado se avisa. → Task 5.
2. **Respuestas reales de Claude:** bloque dentro de ```` ``` ````, con texto después, repetido para la misma tarea (vale el último), con coma decimal, con una banda inexistente (`6`, `7.5`), con un bloque que falta en una sección de dos tareas o con un `task` ajeno. → Task 4.
3. **Intentos de M3 tras el cambio de modelo:** un intento de reading/listening guardado con la forma actual sigue leyéndose idéntico. → Task 3.
4. **Portapapeles bloqueado** (iOS/Safari, permisos): si `navigator.clipboard.writeText` falla, se muestra el paquete en un área de solo lectura con "Select all". → Task 6.
5. **Coproducción a 360 px** (mensaje + infografía + área de texto + contador): sin scroll horizontal y con el área de texto usable. → Task 7 (e2e).

---

### Task 1: Deuda prioritaria de M3

Rama `chore/m3-debt` desde `main`.

**Files:**
- Modify: `src/features/listening/audioUrl.ts`, sus llamadas (`PracticePlayer`, `ListeningSection`, `sectionHelpers.unavailableRecordings`) y tests.
- Modify: `src/features/section/ListeningSection.tsx` (+ test), `src/i18n/locales/{en,es}.json`.
- Modify: `src/content/contentCatalog.ts` y/o `vite.config.ts` (división del bundle).
- Modify: `e2e/practice.spec.ts`, `e2e/section.spec.ts`.

**Interfaces:**
- Produces: `audioUrl(audio: string, scriptHash: string): string` → `${BASE_URL}${audio}?v=${scriptHash.slice(0, 8)}`.

- [ ] **Step 1: Versión del audio (TDD).** Test: `audioUrl('content-audio/b1/x.opus', 'abcdef1234')` termina en `content-audio/b1/x.opus?v=abcdef12`; dos hashes distintos dan URLs distintas. Cambiar la firma y todas las llamadas (pasan `stimulus.scriptHash`). Comprobar que la ruta CacheFirst de Workbox para `/content-audio/` sigue casando con la query (el patrón es por ruta) y que `pnpm check:pwa` pasa.
- [ ] **Step 2: Resincronizar la escucha guiada (TDD).** En `ListeningSection`, si el elemento de audio emite `pause` sin que la fase haya terminado (pausa externa: llamada, notificación, iOS), al volver la página visible (`visibilitychange` → `visible`) o en el siguiente tic del reloj se fija `currentTime` a la posición que marca el reloj y se llama a `play()`; si `play()` se rechaza (no es `AbortError`), se muestra el botón Resume. Tests: (a) un `pause` externo durante una fase `play` seguido de `visibilitychange` visible vuelve a llamar a `play()` con `currentTime` = segundos transcurridos de la fase; (b) con `play()` rechazado aparece Resume.
- [ ] **Step 3: Pista del Resume.** Bajo el botón Resume, texto i18n `section.resumeHint`: en "Tap Resume to continue the recording. Your phone paused the audio." / es "Pulsa Reanudar para seguir con la grabación. Tu móvil ha pausado el audio." Test de que se muestra con el botón.
- [ ] **Step 4: Chunk > 500 kB.** Ejecutar `pnpm build` y localizar el chunk (con `rollup-plugin-visualizer` NO: sin dependencias nuevas; leer el informe de tamaños de Vite y los nombres de chunk). Si es el catálogo (`import.meta.glob` eager), cambiar a carga por nivel con `import.meta.glob` no eager agrupado por `<level>` y un `ContentProvider` que espera a cargar el nivel activo (mostrando el `RouteFallback` existente mientras carga). Si es otra cosa, dividir con `manualChunks`. Criterio: `pnpm build` sin el aviso de 500 kB. Los tests de catálogo existentes siguen pasando (adaptar los que usaban `defaultCatalog` síncrono).
- [ ] **Step 5: e2e.** Añadir: 360 px sin scroll horizontal en práctica de `b1-reading-gapped-text-0001`, `b1-reading-multiple-choice-0001`, `b1-listening-sentence-completion-0001` y en la cabecera de una sección de listening; tras pulsar Play, el botón pasa a Pause **o** el contador/estado cambia (aserción sobre un cambio, tolerando que el audio falle en headless sin colgarse); en la sección de reading, leer N de "N/26" y la nota y comprobar `nota === toScaleMark(N, 26, passRule B1)` (calcular el esperado en el test con la misma regla: redondeo a 1 decimal de N·10/26); en la revisión de práctica, la marca "Incorrect" del ítem contestado mal.
- [ ] **Step 6: Verificar** con la línea completa de `CLAUDE.md` (e2e dos veces).
- [ ] **Step 7: Commits** separados por paso (`fix:`, `feat:`, `perf:`/`refactor:`, `test(e2e):`) y PR A con `Closes` de la issue de la Task 1.

---

### Task 2: Modelo de contenido de writing, criterios y rúbrica

Rama `feat/writing-mediation`.

**Files:**
- Create: `src/domain/grading.ts` (+ test): bandas y criterios.
- Modify: `src/content/examSpec.ts` (+ test), `content/exam-specs/b1.json`, `content/exam-specs/b2.json`.
- Create: `src/content/writingContent.ts` (+ test), `src/content/rubric.ts` (+ test), `src/content/rubrics.ts`, `content/rubrics/b1.json`.
- Modify: `src/content/contentCatalog.ts` (+ test), `scripts/lib/validateContent.ts` (+ test), `src/i18n/locales/{en,es}.json`.

**Interfaces:**
- Produces (`src/domain/grading.ts`):
  - `BANDS = [10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0] as const`; `type Band`; `isBand(v: unknown): v is Band`.
  - `ANCHOR_BANDS = [10, 8, 6.5, 5, 2.5, 0] as const`.
  - `CRITERION_IDS` (los 8 de Global Constraints) `as const`; `type CriterionId`; `isCriterionId(v: unknown): v is CriterionId`.
- Produces (`examSpec.ts`): `rubric.criteria: CriterionId[]` (Zod `z.enum(CRITERION_IDS)`); `gradedCriteria(spec: ExamSpec, taskSpec: TaskSpec): { own: CriterionId[]; mediation: CriterionId[] }` — `mediation` son los criterios de la tarea de `mediation` cuyo `sharedWith === taskSpec.id` (vacío si no hay).
- Produces (`writingContent.ts`):
  ```ts
  type WritingType = 'written-production' | 'written-coproduction-mediation';
  interface WritingTaskBase { id; level: Level; activity: 'writing'; slot; topic; title; instructions: string;
    points: [string, string, string]; source: { origin: 'original'; author: string; reviewedBy?: string };
    allowedWords?: string[]; properNouns?: string[] }
  interface WritingProductionContent extends WritingTaskBase { type: 'written-production' }
  interface WritingCoproductionContent extends WritingTaskBase { type: 'written-coproduction-mediation';
    input: { kind: 'email' | 'chat'; from: string; subject?: string; body: string };
    infographic: { title: string; source: string; sections: { heading: string; facts: string[] }[] };
    mediationFocus: string }
  type WritingTaskContent = WritingProductionContent | WritingCoproductionContent;
  const writingTaskSchema: z.ZodType<WritingTaskContent>;
  function checkWritingAgainstExamSpec(task: WritingTaskContent, spec: ExamSpec): string[];
  ```
  Los límites de palabras **no** van en el contenido: salen del hueco de `exam-specs` (`wordsMin`/`wordsMax`).
- Produces (`rubric.ts` / `rubrics.ts`): `interface Rubric { level: Level; criteria: Partial<Record<CriterionId, { anchors: Record<'10'|'8'|'6.5'|'5'|'2.5'|'0', string> }>> }`; `rubricSchema`; `getRubric(level: Level): Rubric | undefined` (glob eager de `/content/rubrics/*.json`).
- Produces (`contentCatalog.ts`): `type ContentActivity = ObjectiveActivity | 'writing'`; `listRefs(level, activity: ContentActivity): TaskRef[]`; `get(id): TaskContent | undefined` (solo objetivas, sin cambios); `getWriting(id): WritingTaskContent | undefined`. La ruta acepta `/content/<level>/writing/<id>.json`; `/content/rubrics/` no pasa por el catálogo.

- [ ] **Step 1: Tests de `grading.ts`**: `isBand(6.5)`, `isBand(6)` falso, `isBand('6.5')` falso; `isCriterionId('accuracy')`, `isCriterionId('Corrección')` falso.
- [ ] **Step 2: Implementar `grading.ts`.**
- [ ] **Step 3: Criterios por id en `exam-specs` (TDD).** Test: el esquema rechaza `"Corrección"` y acepta `"accuracy"`; `gradedCriteria(b1, writing-2)` → `{ own: [task-fulfilment, organisation, range, accuracy], mediation: [mediation-task, mediation-strategies] }`; para `writing-1`, `mediation: []`. Migrar `b1.json` y `b2.json` a ids (writing: 4; monólogo: task-fulfilment, organisation, phonological-control, range, accuracy; diálogo: task-fulfilment, interaction, phonological-control, range, accuracy; mediación: mediation-task, mediation-strategies). Añadir `criteria.<id>` en en/es con los nombres de Global Constraints (en: "Task fulfilment", "Organisation", "Range and variety", "Accuracy", "Interaction", "Phonological control", "Mediation: task fulfilment", "Mediation strategies").
- [ ] **Step 4: Esquema de writing (TDD).** Tests: una producción válida pasa; `points` con 2 elementos falla; coproducción sin `infographic` falla; `infographic.sections` vacío falla; `checkWritingAgainstExamSpec` falla si el `slot` no existe o su `type` no coincide.
- [ ] **Step 5: Rúbrica (TDD).** Tests: falta un ancla → error; ancla extra (`'7'`) → error (`strictObject`). Escribir `content/rubrics/b1.json` con los 6 criterios de writing + mediación escrita, descriptores **B1 propios** (2–3 frases por ancla, en inglés, parafraseando las hojas de observación y tablas de mediación de [S7] en `docs/exam-format/README.md`).
- [ ] **Step 6: Catálogo y validador (TDD).** Catálogo: tests de `listRefs('B1','writing')` y `getWriting`; un JSON de writing con `activity: 'reading'` falla. Validador (`validateContent.ts`): valida tareas de writing con su esquema y `checkWritingAgainstExamSpec`; aplica `checkCefrLevel` a `instructions`, `points`, `input.body` e infografía (títulos, encabezados, hechos); valida `content/rubrics/*.json`; error si existe contenido de writing de un nivel sin rúbrica o si a la rúbrica le falta algún criterio de `gradedCriteria` de sus huecos de writing. Tests para cada regla.
- [ ] **Step 7: Verificar** (`format:check`, `lint`, `typecheck`, `validate:content`, `test`) y **commit** (`feat: writing content model, criterion ids and B1 rubric`).

---

### Task 3: Intentos con corrección externa y cálculo de notas

**Files:**
- Modify: `src/domain/grading.ts` (+ test), `src/data/attempts.ts` (+ test), `src/data/memory/*`, `src/data/dexie/*`, contrato compartido de intentos.
- Create: `src/domain/wordCount.ts` (+ test).

**Interfaces:**
- Consumes: `Band`, `CriterionId`, `isBand`, `isCriterionId` (Task 2); `toScaleMark`, `PassRule`.
- Produces (`grading.ts`):
  - `interface ExternalGrading { status: 'pending' | 'graded'; marks: Partial<Record<CriterionId, Band>>; feedback?: string; source?: 'parsed' | 'manual'; gradedAt?: number }`
  - `FEEDBACK_MAX = 20_000`
  - `pointsFor(grading: ExternalGrading | undefined, criteria: readonly CriterionId[]): number | undefined` — suma si están todos los criterios; si falta alguno, `undefined`.
  - `sectionMarkFromPoints(points: readonly (number | undefined)[], max: number, rule: PassRule): number | 'pending'`.
- Produces (`wordCount.ts`): `countWords(text: string): number` — fragmentos separados por espacios en blanco que contienen al menos una letra o cifra Unicode.
- Produces (`attempts.ts`): `type AttemptActivity = ObjectiveActivity | 'writing'`; `Attempt.activity: AttemptActivity`; `TaskAttempt` añade `text?: string; medium?: 'typed' | 'paper'; grading?: ExternalGrading`. Los métodos del repositorio aceptan `AttemptActivity`.

- [ ] **Step 1: Tests de notas.** `pointsFor({marks: {task-fulfilment:7, organisation:6.5, range:5, accuracy:6.5}}, writing4)` = 25; falta uno → `undefined`; `sectionMarkFromPoints([25, 30], 80, b1Rule)` = `toScaleMark(55, 80, rule)`; `[25, undefined]` → `'pending'`.
- [ ] **Step 2: Tests de `countWords`.** `''` → 0; `"  Hi   Sam,\n how's it going? "` → 5; `"well-known"` → 1; `"I'm 25 - ok"` → 3 (el guion suelto no cuenta); `"café"` → 1.
- [ ] **Step 3: Implementar** `grading.ts` (añadidos) y `wordCount.ts`.
- [ ] **Step 4: Tests de `sanitizeAttempt`.** Acepta un intento `writing` con `text`, `medium`, `grading` válido; rechaza `medium: 'pen'`, `grading.status: 'done'`, `marks.accuracy: 6`, `marks.Corrección: 5`, `feedback` de 20 001 caracteres; **un intento de reading con la forma de M3 (sin los campos nuevos) sale idéntico** (`toEqual` del objeto de entrada).
- [ ] **Step 5: Implementar** los cambios de tipos y `sanitizeAttempt`; ampliar el contrato compartido con un intento de writing (guardar, `getInProgress('writing')`, `listRecent('writing')`, `recentTaskIds('writing')`) y ejecutarlo contra memoria y Dexie.
- [ ] **Step 6: Dexie.** Los índices actuales (`activity`, `[activity+status]`) bastan: **no** se añade `version(3)` (no hay cambio de esquema ni de datos). Añadir un test que abre la base con una fila de reading escrita como en la versión 2 y comprueba que se lee igual junto a una fila de writing.
- [ ] **Step 7: Verificar y commit** (`feat: external grading on attempts`).

---

### Task 4: Paquete de corrección y lector de notas

**Files:**
- Create: `src/prompts/writingPackage.ts` (+ test), `src/prompts/marksBlock.ts` (+ test).

**Interfaces:**
- Consumes: `WritingTaskContent`, `TaskSpec`, `Rubric`, `CriterionId`, `Band`, `BANDS`, `ANCHOR_BANDS`, `countWords`, `gradedCriteria`.
- Produces:
  ```ts
  interface PackageTask { content: WritingTaskContent; taskSpec: TaskSpec;
    criteria: { own: CriterionId[]; mediation: CriterionId[] }; text?: string; medium: 'typed' | 'paper' }
  function buildWritingPackage(input: { level: Level; tasks: readonly PackageTask[]; rubric: Rubric }): string;
  function formatMarksBlock(taskId: string, marks: Partial<Record<CriterionId, Band | string>>): string; // usado en tests y en el ejemplo del paquete
  interface ExpectedTask { taskId: string; criteria: readonly CriterionId[] }
  type MarksError =
    | { code: 'missing-block' }
    | { code: 'missing-criterion'; criterion: CriterionId }
    | { code: 'invalid-band'; criterion: CriterionId; value: string };
  type ParsedTask =
    | { taskId: string; ok: true; marks: Record<CriterionId, Band> }   // solo las claves esperadas
    | { taskId: string; ok: false; partial: Partial<Record<CriterionId, Band>>; errors: MarksError[] };
  function parseMarksBlocks(text: string, expected: readonly ExpectedTask[]): { tasks: ParsedTask[]; foreignTaskIds: string[] };
  ```
  El texto del paquete es un documento para Claude, no UI: vive como plantillas en inglés en `src/prompts/` (no en i18n).

- [ ] **Step 1: Tests del paquete.** Para una sección B1 (producción + coproducción, typed): contiene el rol ("examiner", "EOI", "Andalucía", "B1", "single marker"), por tarea su id, consigna, las 3 pautas, el intervalo de palabras del hueco y el recuento (`countWords`) del texto, el texto entre delimitadores; en la coproducción, el mensaje de entrada y la infografía en texto y el `mediationFocus`; la rúbrica de cada criterio con sus 6 anclas y la escala completa con la instrucción de usar 9/7/4/1 entre anclas; la petición de feedback en inglés; y un ejemplo de bloque por tarea con los criterios `own` + `mediation`. Con `medium: 'paper'`: no hay texto y sí la frase "attached photo"; sin recuento.
- [ ] **Step 2: Tests del lector.** Casos: bloque limpio; dentro de ```` ``` ````; con texto antes y después; dos bloques de la misma tarea → vale el último; `6,5` → 6.5; `6` → `invalid-band`; `7.5` → `invalid-band`; criterio ausente → `missing-criterion` y lo demás en `partial`; sección con un bloque de dos → la otra `missing-block`; `task: otra-id` → en `foreignTaskIds`; claves y `MRTIACHER-MARKS` en mayúsculas/minúsculas mezcladas y con espacios extra; criterio no esperado se ignora.
- [ ] **Step 3: Implementar** ambos módulos.
- [ ] **Step 4: Verificar y commit** (`feat: writing correction package and marks reader`).

---

### Task 5: Pantallas de escritura (práctica y sección)

**Files:**
- Create: `src/features/writing/` — `WritingHome.tsx`, `WritingPracticePage.tsx`, `WritingSectionPage.tsx`, `WritingTaskView.tsx`, `InfographicCard.tsx`, `WordCounter.tsx`, `useWritingAttempt.ts`, `writingHelpers.ts` (+ tests).
- Modify: `src/app/App.tsx` (rutas), `src/app/routes.tsx` si hace falta, `src/features/section/useSectionStart.ts` y `useSectionClock.ts` (tipos a `AttemptActivity`), `src/i18n/locales/{en,es}.json`.

**Interfaces:**
- Consumes: catálogo (`listRefs`, `getWriting`), `getExamSpec`, `composeSection`, `selectPracticeTask`, `countWords`, repositorio de intentos.
- Produces:
  - Rutas: `/writing` (inicio), `/writing/practice/:taskId`, `/writing/section`, `/writing/attempt/:attemptId` (la pantalla la hace la Task 6; aquí se navega a ella al entregar).
  - `useWritingAttempt(initial: Attempt, onSubmitted: (a: Attempt) => void)` → `{ attempt, setText(taskId, text), saveFailed, submit(), submitting }`.
  - `writingAttemptPath(id: string): string` → `/writing/attempt/${id}`.

- [ ] **Step 1: Tests de `useWritingAttempt`** (con fake timers y repositorio en memoria): `setText` no guarda hasta 1000 ms y guarda una vez tras varias teclas; `pagehide` y `visibilitychange` hidden guardan ya; un fallo de `save` pone `saveFailed` y el texto sigue en memoria; `submit` deja `status: 'completed'`, `finishedAt` y `grading: { status: 'pending', marks: {} }` en cada tarea, guarda y llama a `onSubmitted`; si `submit` falla, no se pierde el texto.
- [ ] **Step 2: Tests de `WritingTaskView`.** Muestra consigna y pautas; en la coproducción, bloques "Message" e "Infographic" (secciones y hechos); el área de texto tiene `spellcheck="false"`, `autocorrect="off"`, `autocapitalize="off"`; `WordCounter` muestra "87 words · target 100–125" y estado bajo/dentro/sobre el intervalo (sin bloquear); en `medium: 'paper'` no hay área de texto y sí el aviso de escribir a mano.
- [ ] **Step 3: Tests de páginas.** Inicio de Writing: modos (práctica con producción/coproducción/"Surprise me" y sección), casilla "I'll write on paper" (en práctica por tarea; en sección una sola elección para las dos tareas), últimos intentos con estado pendiente/nota y enlace a su pantalla; sin contenido del nivel → mensaje "coming soon" existente. Sección: reloj con `durationMinutes` del nivel; al llegar a 0 se entrega lo escrito y se navega a la pantalla del intento; recargar en mitad recupera el texto (intento en curso). Práctica: reloj opcional (casilla "Time myself", cuenta atrás de `durationMinutes / 2`, sin entrega automática).
- [ ] **Step 4: Implementar** pantallas, hook y rutas (reutilizando `useSectionClock` y el patrón de inicio/reanudar/descartar de `SectionPage`). Todo texto en i18n en/es.
- [ ] **Step 5: Verificar y commit** (`feat: writing practice and section screens`).

---

### Task 6: Corrección: copiar paquete, pegar respuesta, notas a mano y resultados

**Files:**
- Create: `src/features/writing/WritingAttemptPage.tsx`, `CopyPackage.tsx`, `PasteMarks.tsx`, `ManualMarks.tsx`, `WritingResults.tsx`, `gradingHelpers.ts` (+ tests).
- Modify: `src/app/App.tsx`, `src/i18n/locales/{en,es}.json`.

**Interfaces:**
- Consumes: `buildWritingPackage`, `parseMarksBlocks`, `gradedCriteria`, `getRubric`, `pointsFor`, `sectionMarkFromPoints`, `FEEDBACK_MAX`, repositorio.
- Produces: `applyGrading(attempt: Attempt, taskId: string, marks: Record<CriterionId, Band>, source: 'parsed' | 'manual', feedback: string | undefined, now: number): Attempt` (puro, en `gradingHelpers.ts`).

- [ ] **Step 1: Tests de `applyGrading`**: pone `status: 'graded'`, `marks`, `source`, `gradedAt`, recorta `feedback` a 20 000; no toca las otras tareas; volver a corregir sobrescribe.
- [ ] **Step 2: Tests de `CopyPackage`**: con `writeText` resuelto muestra "Copied"; con `writeText` rechazado (o sin `navigator.clipboard`) muestra el paquete en un área de solo lectura y un botón "Select all".
- [ ] **Step 3: Tests de `PasteMarks`**: pegar una respuesta con bloques correctos para las dos tareas muestra la vista previa por tarea y "Save marks" guarda ambas con `source: 'parsed'` y el feedback; con una tarea errónea muestra sus errores (mensajes i18n por `code`) y abre `ManualMarks` de esa tarea con `partial` rellenado; nada se guarda sin pulsar guardar; `foreignTaskIds` se avisa.
- [ ] **Step 4: Tests de `ManualMarks`**: un selector por criterio con exactamente las 10 bandas; guardar exige todos los criterios; guarda con `source: 'manual'`.
- [ ] **Step 5: Tests de `WritingResults`**: por tarea, banda por criterio, `/40`; en la coproducción además `/20` de mediación; en sección, nota `toScaleMark(suma, 80, passRule)` y si llega a `minPerActivity`; con una tarea pendiente, "Pending" en lugar de la nota; feedback plegable; texto "Mediation activity mark: pending until oral mediation is available" junto al /20.
- [ ] **Step 6: Implementar** `WritingAttemptPage` (estado: pendiente → copiar/pegar/manual; corregido → resultados con opción "Re-grade") y componentes.
- [ ] **Step 7: Verificación completa** (línea de `CLAUDE.md`) y **commit** (`feat: writing grading flow and results`). Luego rebase de `feat/writing-mediation` sobre `main` si PR A ya está fusionada, verificación otra vez y PR B con `Closes` de las issues de las Tasks 2–6.

---

### Task 7: Primer lote de contenido B1 de writing y e2e

Rama `content/b1-writing-01` desde `main` tras fusionar PR B.

**Files:**
- Create: `content/b1/writing/b1-writing-written-production-0001.json`, `-0002.json`, `content/b1/writing/b1-writing-written-coproduction-mediation-0001.json`, `-0002.json`, `e2e/writing.spec.ts`.
- Modify: `content/rubrics/b1.json` (según la revisión), `README.md` (estado).

- [ ] **Step 1: Escribir las 4 tareas.** Temas distintos entre sí y de los 12 de M3 (housing, health, work, environment, technology, travel, local events, shopping, education, culture, food, animals). Producción: entrada de blog o artículo con 3 pautas. Coproducción: email o chat de un amigo + infografía de datos con fuente ficticia + `mediationFocus` claro (qué datos y para quién). Inglés B1 natural; consignas en estilo oficial sin copiarlo; `source.author: "Claude Code"`.
- [ ] **Step 2: `pnpm validate:content`** hasta que pase (esquema, hueco, nivel CEFR, rúbrica).
- [ ] **Step 3: Revisión del examinador EOI** (la hace el controlador): tareas y rúbrica B1 (descriptores claros, progresivos entre anclas, fieles a B1 sin copiar). Must fix y Should fix se resuelven; segundo pase de confirmación.
- [ ] **Step 4: e2e `writing.spec.ts`:** práctica de una producción (escribir, el contador cambia, entregar, "Copy package" con permiso de portapapeles en Chromium, pegar una respuesta fija con bloque válido, ver /40 y bandas); sección (empezar, `page.clock` para agotar el tiempo, entrega automática conservando el texto, estado pendiente); modo papel (sin área de texto; el paquete menciona la foto); recargar a mitad conserva el texto; 360 px sin scroll horizontal en la coproducción.
- [ ] **Step 5: README** (estado M4) y verificación completa (e2e dos veces).
- [ ] **Step 6: PR C** `feat: first B1 writing content batch`, milestone M4, `Closes` de la issue de la Task 7.
