# Hito 3 — Reading y listening: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Practicar reading y listening con tareas del formato oficial, en dos modos (práctica de una tarea y sección completa), con corrección, explicaciones, intentos guardados, audio pregenerado con Piper y un primer lote de contenido B1.

**Architecture:**
- El contenido es una tarea por archivo JSON (`content/<nivel>/<actividad>/*.json`), validada con Zod. La app la consume a través de un `ContentCatalog` inyectable por contexto.
- La corrección, la selección de tareas y la línea de tiempo del flujo guiado de listening son lógica pura en `src/domain/`.
- Los intentos se guardan con un `AttemptRepository` (memoria y Dexie v2) siguiendo el patrón de los ajustes.
- Las secciones se componen a partir de `content/exam-specs/*.json`.

**Tech Stack:** el existente (React 19, react-router 8, Dexie 4, Zod 4, i18next, vite-plugin-pwa/Workbox, Vitest, Playwright) más Piper TTS y ffmpeg, solo en el PC de desarrollo.

**Spec:** `docs/superpowers/specs/2026-12-01-m3-reading-listening-design.md` (manda), más el spec general y `CLAUDE.md`.

**Dos PRs:**
- Tasks 1–6 en la rama `feat/reading-listening`, con la PR `feat: milestone 3 reading and listening`.
- Task 7 en `content/b1-reading-listening-01`, creada desde `main` **después** de que Jorge fusione la primera PR.

Cada PR lleva el milestone `M3 · Reading y listening` y `Closes #N` de sus issues.

## Global Constraints

- `CLAUDE.md` íntegro:
  - `src/domain/` puro;
  - la UI sin Dexie (solo `useRepositories()`);
  - todo texto visible por i18n en/es;
  - `HashRouter`, sin scroll horizontal a 360 px;
  - coste cero;
  - Conventional Commits;
  - reglas de la capa de datos (contrato compartido, `version(N+1)` con `.upgrade()` y test de migración, lecturas y escrituras dentro de `db.transaction('rw', …)`).
- El contenido de los ejercicios va **solo en inglés**. Ningún texto ni audio de exámenes oficiales.
- Los 4 tipos objetivos (`ObjectiveTaskType`): `matching`, `gapped-text`, `multiple-choice` y `sentence-completion`.
- Penalización:
  - en una opción no reutilizable usada en k ítems hay k − 1 respuestas de más; cada una resta `penaltyPerExtraAnswer`;
  - el ítem cuya clave es esa opción sigue puntuando;
  - los puntos de una tarea nunca bajan de 0;
  - en las tareas con `reusableOptions: true` no hay respuestas de más.
- Nota de sección: `toScaleMark(suma de puntos penalizados de las 3 tareas, 26, passRule)`.
- Respuestas de `sentence-completion`:
  - se normalizan (minúsculas, recortar, colapsar espacios internos, quitar la puntuación de los extremos) y se comparan con las variantes normalizadas;
  - más palabras que `maxWordsPerAnswer` cuenta como incorrecta;
  - sin tolerancia a faltas.
- Listening:
  - en práctica, escuchas libres con contador ("en el examen serían {playCount}");
  - en sección, **flujo guiado**: para cada tarea, lectura `readingTimeSeconds` → escucha 1 → pausa `pauseBetweenPlaysSeconds` → escucha 2 → repaso `reviewTimeSeconds`. Sin pausar, sin avanzar ni retroceder y sin reescuchar. Las respuestas se pueden cambiar hasta el final, y el reloj global es el de la actividad (`durationMinutes`).
- Reading en sección: navegación libre entre las 3 tareas durante `durationMinutes`.
- Como mucho **un intento en curso por actividad**. El cronómetro de sección se basa en `startedAt`, así que sigue corriendo con la app cerrada; si al volver se ha agotado, se muestra "Time's up" y se entrega.
- Audio:
  - Opus en `public/content-audio/<nivel>/<id>.opus`;
  - el JSON guarda `audio`, `durationSeconds` y `scriptHash`;
  - no se precachea, se cachea al escucharlo (Workbox CacheFirst);
  - solo voces de licencia compatible, documentadas en `docs/content/voices.md`.
- Actualización de la PWA: `registerType: 'prompt'` con aviso "New version · Update".

## Review Focus

1. **Recargar o cerrar a mitad de sección:** al volver se ofrece continuar o descartar; el tiempo sigue corriendo; si se agotó, "Time's up" y resultados. En listening guiado se retoma en la fase que toca según el reloj. Lo cubren las Tasks 2 (`phaseAt`), 3 (`getInProgress`) y 5.
2. **La misma opción en varios ítems:** la UI avisa, pero lo permite, y la penalización es k − 1, con mínimo 0. Lo cubren las Tasks 2 y 4.
3. **Respuestas de una palabra** con mayúsculas, puntuación, espacios de más, variantes, o dos palabras cuando el máximo es 1. Lo cubre la Task 2.
4. **Sin contenido** (nivel B2, o un tipo o un hueco sin tareas): mensaje claro, sin pantalla rota. "Sección completa" se desactiva con el motivo si falta algún hueco. Lo cubren las Tasks 4 y 5.
5. **Audio que no carga** (sin conexión y sin caché, archivo ausente): en práctica, mensaje y reintentar. En sección guiada, **antes de empezar** se comprueba que los 3 audios están disponibles; si no, no se puede empezar y se explica por qué. Lo cubre la Task 5.

---

### Task 1: Modelo de contenido y validación

**Files:**
- Create: `src/content/taskContent.ts`, `src/content/taskContent.test.ts`, `src/content/contentCatalog.ts`, `src/content/contentCatalog.test.ts`, `src/content/ContentProvider.tsx`, `src/test/fixtures/content/` (al menos una tarea válida de cada tipo y actividad, B1, más un `.opus` de unos segundos para listening)
- Modify:
  - `src/domain/types.ts`: añadir `OBJECTIVE_TASK_TYPES`, `ObjectiveTaskType` y `ObjectiveActivity`;
  - `src/content/examSpec.ts`: `options` válido también en matching; campos de listening `readingTimeSeconds`, `reviewTimeSeconds`, `pauseBetweenPlaysSeconds`, `maxTaskMinutes`; comentario con la semántica de `penaltyPerExtraAnswer`.
  - `content/exam-specs/b1.json` y `b2.json`:
    - B1 reading-2: `distractors: 2`, `penaltyPerExtraAnswer: 1` y `assumption`;
    - B2 reading-2: `options: 5`;
    - tiempos de listening: 120 / 60 / pausa con `assumption` / 15.
  - `scripts/validate-content.ts`.
  - `docs/exam-format/README.md` (semántica de la penalización).
  - `src/content/examSpec.test.ts` y `src/content/examSpecs.test.ts`.

**Interfaces:**
- Consumes: `Level`, `Activity` de `src/domain/types.ts`; `ExamSpec`, `TaskSpec` y `getExamSpec` del hito 2.
- Produces (`src/content/taskContent.ts`):

```ts
// OBJECTIVE_TASK_TYPES, ObjectiveTaskType y ObjectiveActivity se declaran en src/domain/types.ts (esta tarea los añade) y aquí se reexportan:
export { OBJECTIVE_TASK_TYPES, type ObjectiveTaskType, type ObjectiveActivity } from '../domain/types';
// en domain/types.ts:
//   export const OBJECTIVE_TASK_TYPES = ['matching', 'gapped-text', 'multiple-choice', 'sentence-completion'] as const;
//   export type ObjectiveTaskType = (typeof OBJECTIVE_TASK_TYPES)[number];
//   export type ObjectiveActivity = 'reading' | 'listening';

export interface ScriptTurn { speaker: string; voice: string; text: string }
export type Stimulus =
  | { kind: 'text'; title?: string; paragraphs: { id?: string; text: string }[] } // reading; gapped-text usa marcadores {{gap:ID}}
  | { kind: 'audio'; script: ScriptTurn[]; audio: string; durationSeconds: number; scriptHash: string };

interface TaskContentBase {
  id: string; level: Level; activity: ObjectiveActivity; slot: string; topic: string;
  title: string; instructions: string;
  source: { origin: 'original'; author: string; reviewedBy?: string };
  stimulus?: Stimulus; // obligatorio salvo en reading matching cuyos ítems son los párrafos
}
export interface Option { id: string; text: string }
export interface MatchingContent extends TaskContentBase { type: 'matching'; reusableOptions: boolean; options: Option[];
  items: { id: string; prompt: string; answer: string; explanation: string }[] }
export interface GappedTextContent extends TaskContentBase { type: 'gapped-text'; candidates: Option[];
  items: { id: string; answer: string; explanation: string }[] } // item.id = id del hueco en el texto
export interface MultipleChoiceContent extends TaskContentBase { type: 'multiple-choice';
  items: { id: string; prompt: string; options: Option[]; answer: string; explanation: string }[] }
export interface SentenceCompletionContent extends TaskContentBase { type: 'sentence-completion';
  items: { id: string; prompt: string; answers: string[]; explanation: string }[] } // prompt contiene "___"
export type TaskContent = MatchingContent | GappedTextContent | MultipleChoiceContent | SentenceCompletionContent;

export const taskContentSchema: z.ZodType<TaskContent>;
/** Comprobaciones que necesitan la configuración del examen. Devuelve los mensajes "ruta — mensaje"; vacío si todo está bien. */
export function checkAgainstExamSpec(task: TaskContent, spec: ExamSpec): string[];
```

- Produces (`src/content/contentCatalog.ts`): `createContentCatalog(files: Record<string, unknown>): ContentCatalog`, donde la clave es la ruta (`/content/b1/reading/b1-reading-matching-0001.json`).

```ts
export interface TaskRef { id: string; slot: string; type: ObjectiveTaskType; topic: string } // igual que en domain/taskSelection
export interface ContentCatalog {
  listRefs(level: Level, activity: ObjectiveActivity): TaskRef[];
  get(id: string): TaskContent | undefined;
}
export const defaultCatalog: ContentCatalog; // import.meta.glob('/content/*/*/*.json', { eager: true })
```

- Produces (`src/content/ContentProvider.tsx`): `ContentProvider({ catalog, children })` y `useContent(): ContentCatalog`.

- [ ] **Step 1: Rama.** `git checkout -b feat/reading-listening` desde `main`. Hacer commit del spec del hito 3 y de este plan (`docs: add M3 design and plan`).
- [ ] **Step 2: Tests del esquema de contenido que fallan** (`taskContent.test.ts`, con los fixtures):
  - acepta un fixture de cada tipo;
  - rechaza: una `answer` que no es id de una opción o candidata; una explicación vacía; un `id` que no coincide con la ruta (lo comprueba el catálogo y el validador); un hueco `{{gap:X}}` del texto sin ítem, o un ítem sin hueco; multiple-choice con un número de opciones distinto de 3; sentence-completion sin `answers`; listening sin `stimulus.kind === 'audio'`.
  - `checkAgainstExamSpec`: devuelve un error si el tipo, el número de ítems o los distractores (opciones − ítems, solo si `reusableOptions` es `false`) no coinciden con la tarea `slot` de la configuración, o si el `slot` no existe para esa actividad.
- [ ] **Step 3: Tests de la configuración que fallan** (`examSpec.test.ts`, `examSpecs.test.ts`):
  - `options` se acepta en matching;
  - B1 reading-2 `distractors === 2` y `penaltyPerExtraAnswer === 1`;
  - B2 reading-2 `options === 5`;
  - las tareas de listening tienen `readingTimeSeconds === 120`, `reviewTimeSeconds === 60` y `maxTaskMinutes === 15`.
- [ ] **Step 4: Ejecutar** `pnpm vitest run src/content`. Debe dar FAIL.
- [ ] **Step 5: Implementar** los esquemas, `checkAgainstExamSpec` y el catálogo (valida cada archivo al construirse; un archivo inválido lanza un error con su ruta). Implementar después el `ContentProvider`.
- [ ] **Step 6: Ampliar `validate:content`.** Para cada `content/<nivel>/<actividad>/*.json`:
  - esquema;
  - nombre de archivo igual a `id` y ruta coherente con `level` y `activity`;
  - `checkAgainstExamSpec`;
  - listening:
    - el archivo de audio existe y el `scriptHash` coincide con el hash del guion (misma función de hash que la Task 6; definirla aquí en `src/content/scriptHash.ts`: SHA-256 hex del JSON canónico del guion);
    - `readingTimeSeconds + 2 × durationSeconds + pauseBetweenPlaysSeconds + reviewTimeSeconds ≤ maxTaskMinutes × 60`;
  - reading: la suma de los textos más largos de cada hueco no supera el máximo oficial de palabras por sección (B1 1800, B2 2250; añadir `maxWords` a la actividad reading de cada configuración, con su fuente).

  Si no hay archivos de contenido, no es un error (el primer lote llega en la Task 7). Demostrar 3 fallos (tipo que no coincide, audio ausente, presupuesto de tiempo excedido) alterando temporalmente los fixtures copiados a un directorio temporal, y revertir.
- [ ] **Step 7: Documentar** la semántica de la penalización en `docs/exam-format/README.md` y en el comentario de `penaltyPerExtraAnswer`.
- [ ] **Step 8: Verificar** con `pnpm format:check && pnpm lint && pnpm typecheck && pnpm validate:content && pnpm test`.
- [ ] **Step 9: Commit.** `feat: add task content model and validation`

### Task 2: Dominio (corrección, selección y línea de tiempo)

**Files:**
- Create: `src/domain/taskScoring.ts`, `src/domain/taskSelection.ts`, `src/domain/listeningTimeline.ts`, cada uno con su `*.test.ts`; `src/content/toScorableTask.ts` y su test
- Modify: `src/content/contentCatalog.ts` (su `TaskRef` pasa a reexportar el de `src/domain/taskSelection.ts`)

**Interfaces:**
- Consumes: `ObjectiveTaskType` de `src/domain/types.ts` (Task 1). Los tres archivos del dominio no importan content ni React.
- Produces también, en `src/content/toScorableTask.ts`: `toScorableTask(task: TaskContent, taskSpec: TaskSpec): ScorableTask`.
  - `accepted` toma la clave (id de opción) o las variantes de `answers`;
  - `penaltyPerExtraAnswer` sale de la configuración, o 0;
  - `reusableOptions` sale del contenido (`false` si el tipo no lo tiene);
  - `maxWordsPerAnswer` sale de la configuración.

  Test: un fixture de cada tipo se convierte con los valores esperados.
- Produces:

```ts
// taskScoring.ts
export interface ScorableTask {
  type: ObjectiveTaskType;
  items: { id: string; accepted: string[] }[]; // ids de opción, o variantes de texto en sentence-completion
  reusableOptions: boolean;
  penaltyPerExtraAnswer: number;              // 0 si la configuración no lo define
  maxWordsPerAnswer?: number;
}
export type Answers = Record<string, string | undefined>; // itemId → id de opción o texto libre
export interface ItemResult { itemId: string; status: 'correct' | 'incorrect' | 'unanswered'; given?: string }
export interface TaskScore { correct: number; extraAnswers: number; penalty: number; points: number; maxPoints: number; items: ItemResult[] }
export function normalizeAnswer(text: string): string;
export function scoreTask(task: ScorableTask, answers: Answers): TaskScore;
/** Ids de opción usados en más ítems de los permitidos (para el aviso de la UI). */
export function overusedOptions(task: ScorableTask, answers: Answers): string[];

// taskSelection.ts
export interface TaskRef { id: string; slot: string; type: ObjectiveTaskType; topic: string }
export function selectPracticeTask(pool: TaskRef[], filter: { type?: ObjectiveTaskType }, recentIds: readonly string[], random: () => number): TaskRef | null;
/** Una tarea por slot, en el orden de `slots`; null si algún slot no tiene tareas. */
export function composeSection(slots: readonly string[], pool: TaskRef[], recentIds: readonly string[], random: () => number): TaskRef[] | null;

// listeningTimeline.ts
export interface GuidedTaskTiming { readingSeconds: number; audioSeconds: number; pauseSeconds: number; reviewSeconds: number; plays: number }
export type PhaseKind = 'reading' | 'play' | 'pause' | 'review';
export interface Phase { taskIndex: number; kind: PhaseKind; playNumber?: number; startsAt: number; endsAt: number } // segundos desde el inicio
export function buildTimeline(tasks: readonly GuidedTaskTiming[]): Phase[];
export function phaseAt(timeline: readonly Phase[], elapsedSeconds: number): { phase: Phase; offsetSeconds: number } | { done: true };
```

Reglas que las firmas no determinan:
- **`selectPracticeTask`:** filtra por tipo; prefiere las que no están en `recentIds`; elige con `random`. Si todas son recientes, toma la que aparece **más atrás** en `recentIds` (la menos reciente). Si no hay ninguna, devuelve `null`.
- **`composeSection`:** igual por slot, más **ningún `topic` repetido** dentro de la sección (búsqueda con vuelta atrás; los pools son pequeños). Si el tema es imposible de cumplir, relaja primero "no reciente" y por último "no repetir tema". Solo devuelve `null` si algún slot está vacío.
- **`buildTimeline`:** por tarea, `reading`, luego por cada escucha `play` (con su `playNumber`) y, entre escuchas, `pause`; al final `review`. Sin huecos entre fases.

- [ ] **Step 1: Tests que fallan.**
  - **`normalizeAnswer`:** `'  Kitchen. '` da `'kitchen'`; `'New   York'` da `'new york'`; `'¿Paris?'` da `'paris'`.
  - **`scoreTask`, sentence-completion** (Review Focus 3): con `accepted: ['colour','color']`, `'COLOR'` cuenta como correcta; con `maxWordsPerAnswer: 1`, `'the colour'` es incorrecta; `''` y `undefined` son `unanswered`.
  - **`scoreTask`, matching no reutilizable** (Review Focus 2): 6 ítems con clave A..F; respuestas `{1:A, 2:A, 3:A, 4:D, 5:E, 6:F}` con penalización 1 dan `correct === 4`, `extraAnswers === 2`, `points === 2`. Una variante con todo mal y respuestas de más da `points === 0` (nunca negativo).
  - **`scoreTask`, matching reutilizable:** opciones A–E repetidas da `extraAnswers === 0`.
  - **`overusedOptions`** devuelve `['A']` en el caso anterior.
  - **`selectPracticeTask`:**
    - con `random = () => 0` y un pool de 3 con 1 reciente, nunca devuelve la reciente;
    - con todas recientes, devuelve la menos reciente;
    - con un tipo sin tareas, devuelve `null`.
  - **`composeSection`:**
    - con 3 slots × 2 tareas y temas distintos, no repite tema para ninguna semilla (probar `random` con 20 semillas);
    - con un slot vacío, `null`;
    - con temas forzosamente repetidos, devuelve sección igualmente.
  - **`buildTimeline` y `phaseAt`** con `{reading:120,audio:150,pause:30,review:60,plays:2}` × 3 (Review Focus 1):
    - la fase 0 es `reading` 0–120, luego `play` 1 120–270, `pause` 270–300, `play` 2 300–450 y `review` 450–510;
    - `phaseAt(t, 125)` da `play` 1 con `offsetSeconds: 5`;
    - `phaseAt(t, 10_000)` da `{ done: true }`.
- [ ] **Step 2: Ejecutar** `pnpm vitest run src/domain`. Debe dar FAIL (capturar la salida en el informe).
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** `pnpm test && pnpm lint && pnpm typecheck`. Debe dar PASS.
- [ ] **Step 5: Commit.** `feat: add task scoring, task selection and guided listening timeline`

### Task 3: Intentos, ajustes compartidos y actualización de la PWA

**Files:**
- Create: `src/data/attempts.ts`, `src/data/attemptRepository.contract.ts`, `src/data/dexie/migrations.test.ts`, `src/app/settings/SettingsProvider.tsx` (y su test), `src/ui/UpdatePrompt.tsx` (y su test)
- Modify:
  - `src/data/repositories.ts` (`attempts: AttemptRepository`);
  - `src/data/memory/createMemoryRepositories.ts`, `src/data/dexie/db.ts` (`version(2)`), `src/data/dexie/createDexieRepositories.ts` y sus tests;
  - `src/app/App.tsx` / `bootstrap.tsx` (`SettingsProvider`, `ContentProvider`, `UpdatePrompt`);
  - `src/features/settings/SettingsPage.tsx` (usar `useSettings`);
  - `vite.config.ts` (`registerType: 'prompt'` y `runtimeCaching` CacheFirst para `/content-audio/` con `cacheName: 'audio'` y expiración de 200 entradas);
  - `src/i18n/locales/*.json`.

**Interfaces:**
- Consumes: `TaskScore` y `Answers` (Task 2); `ObjectiveActivity` (Task 1).
- Produces (`src/data/attempts.ts`):

```ts
export type AttemptMode = 'task' | 'section';
export type AttemptStatus = 'in-progress' | 'completed' | 'abandoned';
export interface TaskAttempt { taskId: string; answers: Answers; plays: number; score?: TaskScore }
export interface Attempt {
  id: string; mode: AttemptMode; level: Level; activity: ObjectiveActivity; status: AttemptStatus;
  startedAt: number; deadlineAt?: number; finishedAt?: number; // epoch ms
  tasks: TaskAttempt[]; sectionMark?: number; timedOut?: boolean;
}
export interface AttemptRepository {
  save(attempt: Attempt): Promise<void>;                       // upsert
  get(id: string): Promise<Attempt | undefined>;
  getInProgress(activity: ObjectiveActivity): Promise<Attempt | undefined>;
  listRecent(activity: ObjectiveActivity, limit: number): Promise<Attempt[]>; // completed, de más nuevo a más antiguo
  recentTaskIds(activity: ObjectiveActivity, limit: number): Promise<string[]>; // de intentos completed, de más nuevo a más antiguo, sin duplicados
}
export function sanitizeAttempt(raw: unknown): Attempt | undefined; // filas corruptas se ignoran
```

- Produces: `useSettings(): { settings: Settings; update(patch: Partial<Settings>): Promise<boolean> }`. Es optimista y persiste antes de aplicar, con el mismo patrón que la actual `SettingsPage`, que se traslada aquí.
- Produces: `requestPersistentStorage(): Promise<void>` en `src/data/`. Llama a `navigator.storage?.persist?.()` como mucho una vez por sesión e ignora cualquier fallo.
- Dexie: `version(2).stores({ settings: 'id', attempts: '&id, activity, status, startedAt, [activity+status]' })`.

- [ ] **Step 1: Tests que fallan.**
  - **Contrato de `AttemptRepository`** (memoria y Dexie): `save`/`get`; `getInProgress` solo devuelve `in-progress` de esa actividad; `listRecent` ordena por `finishedAt` descendente y respeta `limit`; `recentTaskIds` sin duplicados; una fila corrupta escrita a mano en Dexie se ignora.
  - **Migración** (Review Focus 1 y regla de `CLAUDE.md`): crear la BD con un esquema solo `version(1)`, guardar ajustes `{ uiLanguage: 'es', targetLevel: 'B2' }`, cerrar, abrir con `MrtIAcherDB` (v2) y comprobar que los ajustes siguen y que `attempts` existe y está vacía.
  - **`useSettings`:** cambiar el nivel persiste y se refleja en otro componente que consume el hook; un fallo al persistir revierte.
  - **`UpdatePrompt`:** con `needRefresh` simulado, se muestra "New version" y el botón llama a `updateServiceWorker(true)`.
  - **`requestPersistentStorage`:** si `persist` rechaza, no lanza.
- [ ] **Step 2: Ejecutar** `pnpm test`. Debe dar FAIL.
- [ ] **Step 3: Implementar.** Ajustar los tests de `SettingsPage` existentes, que deben seguir pasando.
- [ ] **Step 4: Verificar** con `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:pwa`. Comprobar en `dist/sw.js` que hay una ruta de runtime caching para `content-audio`.
- [ ] **Step 5: Commit.** `feat: add attempts repository, shared settings and update prompt`

### Task 4: Modo práctica (pantallas de entrada, componentes de tarea y revisión)

**Files:**
- Create:
  - `src/features/activity/ActivityHome.tsx` (entrada común a reading y listening);
  - `src/features/tasks/MatchingTask.tsx`, `GappedTextTask.tsx`, `MultipleChoiceTask.tsx`, `SentenceCompletionTask.tsx`, `TaskView.tsx` (despacha por tipo);
  - `src/features/tasks/TaskReview.tsx`;
  - `src/features/listening/PracticePlayer.tsx`;
  - `src/features/practice/PracticePage.tsx`;
  - sus tests.
- Modify: `src/app/App.tsx` (rutas `/reading`, `/listening`, `/:activity/practice/:taskId`, `/:activity/practice/:taskId/review/:attemptId`) e i18n.

**Interfaces:**
- Consumes: `useContent()` (Task 1); `scoreTask`, `overusedOptions` y `selectPracticeTask` (Task 2); `useRepositories().attempts`, `useSettings()` y `requestPersistentStorage` (Task 3); `getExamSpec` (hito 2).
- Produces: `TaskView({ task, taskSpec, answers, onChange, disabled? })`, que la Task 5 reutiliza; y `TaskReview({ task, score, attempt })`.

Comportamiento:
- **`ActivityHome`:**
  - tipos de tarea disponibles (solo los que tienen contenido) y "Surprise me";
  - "Full section", desactivado con el motivo si `composeSection` daría `null` (Review Focus 4);
  - los últimos 5 resultados;
  - aviso de intento en curso (continuar o descartar);
  - sin contenido para el nivel: "B2 content is on its way" (Review Focus 4).
- **Práctica:**
  - al empezar crea un intento `in-progress` (si ya hay uno de la actividad, pregunta si descartarlo) y llama a `requestPersistentStorage()`;
  - cada cambio de respuesta se guarda;
  - "Check answers" corrige con `scoreTask`, guarda `completed` y navega a la revisión.
- **Aviso de opción repetida** (Review Focus 2): junto a los ítems afectados, "Option A is used more than once — in the exam this costs 1 point". No bloquea.
- **`PracticePlayer`** (Review Focus 5):
  - `<audio>` con controles propios (reproducir/pausar y barra de posición);
  - contador "Played 3 times · in the exam: 2" (cuenta una escucha cada vez que el audio llega al final);
  - si el audio falla, "Audio unavailable" y un botón de reintentar.
- **`TaskReview`:** por ítem, tu respuesta, la correcta y la explicación, más aciertos, respuestas de más y puntos. En listening, el reproductor sin límite y la transcripción del guion por hablantes.
- **Accesibilidad:** las respuestas son `<select>` nativos o grupos de radios con `<label>`. En gapped-text, cada hueco del texto es un `<select>` enfocable en su sitio. Nada de arrastrar.

- [ ] **Step 1: Tests que fallan** (Testing Library con un `ContentProvider` de fixtures y repos en memoria):
  - `ActivityHome` muestra solo los tipos con contenido; con el nivel B2 sin contenido, muestra el mensaje;
  - "Full section" está desactivado si falta un slot;
  - completar un matching fixture, "Check answers" → la revisión muestra el número de aciertos y las explicaciones, y el intento queda `completed` en el repo;
  - usar la misma opción en dos ítems → aparece el aviso y la penalización se refleja en la revisión;
  - sentence-completion acepta una variante;
  - recargar a mitad (desmontar y volver a montar con el mismo repo) → se ofrece continuar y las respuestas siguen ahí;
  - `PracticePlayer`: disparar `ended` dos veces → "Played 2 times"; disparar `error` → "Audio unavailable" y reintentar.
- [ ] **Step 2: Ejecutar** `pnpm test`. Debe dar FAIL.
- [ ] **Step 3: Implementar**, con el diseño responsive del spec §7.6 (texto o reproductor arriba en el móvil, dos columnas en escritorio).
- [ ] **Step 4: Verificar** con `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
- [ ] **Step 5: Commit.** `feat: add practice mode for reading and listening`

### Task 5: Modo sección (reading con cronómetro y listening guiado)

**Files:**
- Create: `src/features/section/SectionPage.tsx`, `ReadingSection.tsx`, `ListeningSection.tsx`, `SectionResults.tsx`, `useSectionClock.ts`, y sus tests
- Modify: `src/app/App.tsx` (rutas `/:activity/section`, `/:activity/section/results/:attemptId`) e i18n.

**Interfaces:**
- Consumes: `composeSection`, `buildTimeline`, `phaseAt` y `scoreTask` (Task 2); `toScaleMark` (hito 2); `TaskView` (Task 4); `AttemptRepository` (Task 3); `getExamSpec`.
- Produces: `useSectionClock(attempt, now = Date.now)`, que devuelve `{ remainingMs, expired }` a partir de `startedAt` y `deadlineAt` (= `startedAt + durationMinutes × 60_000`). Se inyecta el reloj en los tests.

Comportamiento:
- **Inicio:**
  - `composeSection` con los slots de la configuración y `recentTaskIds(activity, 10)`;
  - crea el intento `in-progress` con `deadlineAt`;
  - listening (Review Focus 5): antes de crear el intento, comprueba que los 3 audios se pueden cargar (`fetch` HEAD o cargar metadatos). Si alguno falla, muestra el motivo y no deja empezar.
- **Reading:** pestañas o Anterior/Siguiente entre las 3 tareas; reloj visible; "Submit section" con confirmación; al expirar, entrega automática con `timedOut: true` y pantalla "Time's up".
- **Listening guiado:**
  - la línea de tiempo sale de `buildTimeline`, con los tiempos de la configuración y `durationSeconds` de cada tarea;
  - en cada tic, `phaseAt(elapsed)` decide la fase: lectura con cuenta atrás, reproducción con el audio posicionado en `offsetSeconds` (así, al volver tras cerrar la app se retoma donde toca, sin repetir escuchas perdidas), pausa o repaso;
  - sin controles de audio; al llegar a `done` o expirar el reloj global, entrega;
  - las respuestas de las tareas ya iniciadas se pueden editar en cualquier fase.
- **Volver con un intento de sección en curso** (Review Focus 1): continuar o descartar. Si `expired` al volver, "Time's up" y entrega.
- **`SectionResults`:**
  - "N/26", con los aciertos y las penalizaciones por separado;
  - la nota `toScaleMark(sum(points), 26, passRule)`;
  - "Pass mark reached (≥ 5)" o "Below 5";
  - la revisión de cada tarea con `TaskReview`.

- [ ] **Step 1: Tests que fallan** (reloj y audio simulados):
  - **Reading:**
    - responder y entregar → el resultado muestra N/26 y la nota correcta;
    - avanzar el reloj más allá del límite → "Time's up", intento `completed` con `timedOut`;
    - desmontar, avanzar el reloj 10 minutos y volver a montar → el reloj muestra 10 minutos menos y las respuestas siguen.
  - **Listening:**
    - en t = 0 se ve la cuenta atrás de lectura y no hay botón de reproducir;
    - en t = `readingSeconds + 5` se ordena reproducir con `currentTime ≈ 5`;
    - volver a montar en t dentro de la 2.ª escucha → reproduce desde el desfase, sin volver a la 1.ª;
    - un audio que falla en la comprobación previa → no se puede empezar y se ve el motivo.
  - **Composición:** dos secciones seguidas no repiten las mismas tareas si hay alternativas.
- [ ] **Step 2: Ejecutar** `pnpm test`. Debe dar FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar** con `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
- [ ] **Step 5: Commit.** `feat: add timed reading section and guided listening section`

### Task 6: Herramientas de audio (Piper) y comprobación de nivel

**Files:**
- Create: `scripts/setup-piper.ts`, `scripts/generate-audio.ts`, `scripts/lib/cefrLevel.ts` (y su test), `scripts/data/` (lista de vocabulario por nivel, si se usa), `docs/content/voices.md`, `docs/content/level-check.md`
- Modify: `package.json` (scripts `setup:piper`, `generate:audio`), `.gitignore` (`tools/`), `scripts/validate-content.ts` (comprobación de nivel), `CLAUDE.md` (flujo de contenido y audio)

**Interfaces:**
- Consumes: `scriptHash` (Task 1); `taskContentSchema`.
- Produces:
  - `pnpm setup:piper`: instala Piper para Windows y las voces elegidas en `tools/piper/`, con descargas verificadas por SHA-256, y comprueba que `ffmpeg` está en el PATH (si no, instrucciones claras).
  - `pnpm generate:audio [--force]`: para cada tarea de listening cuyo `scriptHash` no coincide o cuyo audio falta:
    - sintetiza cada turno con su voz;
    - añade 0,6 s de silencio entre turnos (valor por defecto, ajustable);
    - concatena y codifica en Opus mono a unos 24 kbps;
    - escribe `public/content-audio/<nivel>/<id>.opus` y actualiza en el JSON `audio`, `durationSeconds` y `scriptHash`.
  - `checkCefrLevel(text: string, level: Level): { ok: boolean; details: string }`, usado por `validate:content` en los textos de reading y en los guiones de listening.

- [ ] **Step 1: Elegir las voces y documentar sus licencias.** Revisar las fichas de los modelos de Piper y elegir 2 o 3 voces inglesas (británica y americana) entrenadas con datos de licencia compatible con la distribución del audio (p. ej. VCTK o LibriTTS-R, CC BY 4.0). Anotar en `docs/content/voices.md` el modelo, la URL, el conjunto de datos, la licencia y la atribución requerida. Si ninguna es adecuada, informar con BLOCKED y no seguir.
- [ ] **Step 2: Parada del controlador.** Antes de ejecutar ninguna descarga, el implementador informa con NEEDS_CONTEXT de la lista exacta de URLs y tamaños; **el controlador pide confirmación a Jorge**. Después se continúa.
- [ ] **Step 3: Scripts de setup y generación.** El test unitario de la parte pura cubre la construcción de la lista de turnos y la actualización del JSON. Prueba real: generar el audio de un fixture y comprobar que se reproduce y que `durationSeconds` es razonable.
- [ ] **Step 4: Comprobación de nivel.** Implementar `checkCefrLevel` con una heurística sin coste ni Python en el CI (lista de vocabulario por nivel de licencia compatible, más una medida de legibilidad), documentada en `docs/content/level-check.md` con la fuente de la lista y su licencia. Tests: un texto A2/B1 sencillo pasa en B1; un texto C1 académico falla en B1. Integrarla en `validate:content` como bloqueante.
- [ ] **Step 5: Verificar** con `pnpm format:check && pnpm lint && pnpm typecheck && pnpm validate:content && pnpm test`.
- [ ] **Step 6: PR.**
  - `git push -u origin feat/reading-listening`;
  - `gh pr create` con milestone M3 y `Closes #` de las issues de las Tasks 1–6;
  - cuerpo en español terminado con la línea de atribución de Claude Code;
  - esperar a que `ci` esté en verde.

  La fusión la hace Jorge.

### Task 7: Primer lote de contenido B1 y e2e

**Files:**
- Create: `content/b1/reading/*.json` (6), `content/b1/listening/*.json` (6), `public/content-audio/b1/*.opus` (6), `e2e/practice.spec.ts`, `e2e/section.spec.ts`
- Modify: `README.md` (estado), `docs/content/voices.md` (atribuciones usadas)

**Interfaces:**
- Consumes: todo lo anterior. La rama `content/b1-reading-listening-01` se crea desde `main` una vez fusionada la PR de las Tasks 1–6.

- [ ] **Step 1: Generar las 12 tareas**, 2 por slot (`reading-1..3`, `listening-1..3`), con temas distintos dentro de cada actividad, siguiendo `docs/exam-format/andalucia-b1.md`:
  - inglés natural de nivel B1;
  - instrucciones en el estilo oficial, sin copiarlo;
  - explicaciones que citen el texto;
  - guiones de listening con 1–3 hablantes y voces variadas;
  - `source.author: "Claude Code"`;
  - no copiar textos de los materiales de la Junta ni de exámenes.
- [ ] **Step 2: Generar los audios** con `pnpm generate:audio`, escuchar uno de cada tipo y ajustar si suena mal.
- [ ] **Step 3: Ejecutar `pnpm validate:content`** (esquema, configuración, nivel, presupuestos de palabras y de tiempo, audio). Corregir hasta que pase.
- [ ] **Step 4: Revisión de contenido** (la hace el controlador). Un agente revisor, con instrucciones de revisor de exámenes de la EOI, comprueba el inglés, el nivel B1, que haya una única respuesta correcta por ítem, que las explicaciones sean correctas y que se respete el formato. Se corrigen sus hallazgos.
- [ ] **Step 5: E2E con contenido real.**
  - `practice.spec.ts`: hacer una tarea de reading, ver la revisión y la explicación; en listening, ver el contador de escuchas.
  - `section.spec.ts`: empezar una sección de reading, entregar y ver N/26 con la nota.
  - El flujo guiado de listening se prueba en e2e solo hasta que empieza la primera escucha, con `page.clock` para no esperar minutos reales.
- [ ] **Step 6: Verificar** con la línea completa de `CLAUDE.md`, incluidos `pnpm check:pwa` y `pnpm e2e`.
- [ ] **Step 7: PR.** `feat: first B1 reading and listening content batch`, con milestone M3, `Closes #` de la issue de la Task 7 y el CI en verde. La fusión la hace Jorge.
