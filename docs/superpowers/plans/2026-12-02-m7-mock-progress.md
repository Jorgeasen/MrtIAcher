# Hito 7 — Simulacros, progreso y copia de seguridad: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simulacro del examen completo (parte escrita y oral, con pausas entre actividades y repetición de una actividad abandonada), panel de progreso con nota estimada, evolución, racha y vocabulario, y exportar/importar todo el progreso combinando dispositivos.

**Architecture:**
- El simulacro es una ficha (`MockExam`) que enlaza intentos de sección existentes. Las páginas de sección actuales ganan un "modo simulacro".
- Las notas por actividad, el resultado del simulacro, la nota estimada, la evolución y la racha son funciones puras en `src/domain/progress/`, alimentadas por los intentos guardados.
- La copia de seguridad es un JSON con versión, validado con Zod y combinado por una función pura antes de escribirse en una transacción.

**Tech Stack:** el existente. Sin dependencias nuevas (gráfico en SVG propio).

**Spec:** `docs/superpowers/specs/2026-12-02-m7-mock-progress-design.md` (manda), más el spec general y `CLAUDE.md`.

**Una PR:** Tasks 1–6 en `feat/mock-progress` (ya contiene el diseño y este plan). PR `feat: milestone 7 mock exams, progress and backup`, milestone `M7 · Simulacros y progreso`, `Closes #N` de las 6 issues. La fusiona Jorge.

## Global Constraints

- `CLAUDE.md` íntegro: `src/domain/` puro; UI sin Dexie; i18n en/es; `HashRouter`; 360 px; TS strict sin `any`; reglas de la capa de datos (contrato compartido, `version(N+1)` con prueba de migración, `db.transaction('rw', …)`).
- **Partes del simulacro:** escrita = reading → listening → writing; oral = speaking (monólogo, diálogo y mediación oral). Pausa permitida entre actividades, nunca dentro.
- **Estados:** `written` | `oral-pending` | `oral` | `completed` | `abandoned`. Abierto = ni `completed` ni `abandoned`. **Como mucho un simulacro abierto.**
- **Actividad abandonada o sin entregar:** "Repetir esta actividad" (nueva sección en ese paso) o "Contarla como no presentada" (`'absent'` → no apto).
- **Resultado:** `computeExamResult` sobre reading, listening, writing, speaking y mediación; pendiente mientras falte una nota.
- **Nota estimada:** por actividad, la sección más reciente **completamente corregida**; aviso si hay una más nueva pendiente. Mediación con la misma regla que la página de Mediación (última oral y escrita corregidas de cualquier intento).
- **Racha:** días locales con un intento terminado o un repaso de vocabulario.
- **Copia de seguridad:** `{ app: 'mrtiacher', format: 1, exportedAt, data: { settings, attempts, mockExams, vocabCards, ownWords, reviewLogs } }`, sin grabaciones. Combinar: intentos por id con orden en curso < abandonado < completado y, a igualdad, `gradedAt`/`finishedAt` más reciente; simulacros por id con el orden de estados y, a igualdad, el más reciente; tarjetas por id con `lastReview` más reciente (o más `reps`); palabras propias por id con `createdAt` más reciente; historial unión por id; ajustes locales conservados y temas activos unidos. Todo o nada, en una transacción; resumen y confirmación antes.

## Review Focus

1. **Importar un archivo inválido** (JSON roto, otra app, `format` desconocido, filas corruptas, vacío): no cambia nada y lo explica. → Task 6.
2. **Importar dos veces el mismo archivo:** el segundo no añade ni cambia nada. → Task 6.
3. **Cerrar la app entre actividades o en mitad de una del simulacro:** al volver, el simulacro sigue donde estaba (la sección en curso conserva su reloj). → Task 3.
4. **Sección suelta y de simulacro de la misma actividad en curso a la vez:** ninguna bloquea ni borra a la otra. → Tasks 1 y 3.
5. **Progreso a 360 px** con gráfico y tabla de actividades: sin scroll horizontal. → Task 5.

---

### Task 1: Datos del simulacro

**Files:**
- Create: `src/data/mockExams.ts`, `src/data/memory/mockExamRepository.ts`, `src/data/dexie/mockExamRepository.ts`, `src/data/mockExamRepository.contract.ts`.
- Modify: `src/data/attempts.ts` (+ memoria, Dexie, contrato), `src/data/repositories.ts`, `src/data/dexie/db.ts` (`version(5)`), migraciones.

**Interfaces:**
- Produces:
  ```ts
  type MockStatus = 'written' | 'oral-pending' | 'oral' | 'completed' | 'abandoned';
  type MockActivity = 'reading' | 'listening' | 'writing' | 'speaking';
  interface MockStep { activity: MockActivity; attemptId?: string; absent?: boolean }
  interface MockExam { id: string; level: Level; startedAt: number; status: MockStatus; steps: MockStep[]; current: number; finishedAt?: number }
  const MOCK_STEPS: readonly MockActivity[] = ['reading', 'listening', 'writing', 'speaking'];
  interface MockExamRepository { save(m: MockExam): Promise<void>; get(id): Promise<MockExam | undefined>;
    getOpen(): Promise<MockExam | undefined>; listRecent(limit: number): Promise<MockExam[]> }
  ```
  - `Attempt.mockExamId?: string`. `AttemptRepository.getInProgress(activity)` **ignora** intentos con `mockExamId`; nuevo `getInProgressForMock(mockExamId, activity)`.
  - Dexie `version(5)`: `mockExams: '&id, status, startedAt'` y el índice `mockExamId` en `attempts`.

- [ ] **Step 1: Contrato del simulacro** (memoria y Dexie): guardar y leer; `getOpen` devuelve el abierto y no uno `completed`/`abandoned`; `listRecent` del más nuevo al más viejo; `sanitize` rechaza estados desconocidos, pasos con actividad inválida y `current` fuera de rango.
- [ ] **Step 2: Contrato de intentos:** con un intento suelto en curso y otro de simulacro en curso de la misma actividad, `getInProgress` devuelve el suelto y `getInProgressForMock(id, activity)` el del simulacro; un intento sin `mockExamId` se lee igual que antes.
- [ ] **Step 3: Migración** de una base en versión 4 (intentos, ajustes, grabaciones, vocabulario) a la 5 con todo igual y la tabla nueva vacía.
- [ ] **Step 4: Implementar y verificar; commit** (`feat: mock exam data`).

---

### Task 2: Notas, resultado y progreso (dominio puro)

**Files:**
- Create: `src/domain/progress/marks.ts`, `mockResult.ts`, `estimate.ts`, `history.ts`, `streak.ts` (+ tests).
- Modify: `src/features/mediation/MediationHub.tsx` (usar la función compartida de mediación).

**Interfaces:**
- Consumes: `computeExamResult`, `toScaleMark`, `pointsFor`, `sectionMarkFromPoints`, `speakingSectionMark`, `mediationActivityMark`, `ExamSpec`.
- Produces:
  ```ts
  interface MarkContext { spec: ExamSpec; criteriaOf(taskId: string): { own: CriterionId[]; mediation: CriterionId[] } | undefined }
  // Nota de sección (0–10) o 'pending'; solo intentos completados en modo sección.
  function sectionMark(attempt: Attempt, ctx: MarkContext): number | 'pending' | undefined;   // undefined si no aplica (práctica, abandonado…)
  function latestMediation(attempts: readonly Attempt[], ctx: MarkContext): { oral?: number; written?: number; mark: number | 'pending' };
  function mockResult(mock: MockExam, attempts: readonly Attempt[], ctx: MarkContext): ExamResult;
  function estimatedResult(attempts: readonly Attempt[], level: Level, ctx: MarkContext):
    { result: ExamResult; newerPending: Partial<Record<Activity, boolean>> };
  function markHistory(attempts: readonly Attempt[], level: Level, ctx: MarkContext): Record<Activity, { at: number; mark: number }[]>;
  function practiceDays(attempts: readonly Attempt[], logs: readonly { reviewedAt: number }[]): Set<number>;  // inicios de día local
  function streak(days: ReadonlySet<number>, now: number): number;  // días seguidos hasta hoy (o ayer si hoy aún no)
  ```
  - Reading/listening: `sectionMark` = `attempt.sectionMark` existente; writing: `sectionMarkFromPoints` de los dos `own`; speaking: `speakingSectionMark` de monólogo y diálogo. La mediación del simulacro sale de su escrita (coproducción del paso de writing) y su oral (tarea de mediación del paso de speaking); un paso `absent` da `'absent'` en su actividad (y mediación `'absent'` si falta su parte).

- [ ] **Step 1: Tests de `sectionMark`:** reading completado con `sectionMark` 7.3 → 7.3; writing con las dos tareas corregidas → `toScaleMark(suma, 80, rule)`; writing con una tarea pendiente → `'pending'`; speaking igual con `speakingSectionMark`; práctica (`mode: 'task'`) → `undefined`.
- [ ] **Step 2: Tests de `mockResult`:** simulacro con las cinco notas → apto/no apto como `computeExamResult`; con writing pendiente → `outcome: 'pending'`; con el paso de listening `absent` → listening `'absent'` y `outcome: 'no-apto'`.
- [ ] **Step 3: Tests de `estimatedResult`:** usa la sección completa más reciente aunque haya una más nueva pendiente y marca `newerPending.writing = true`; ignora intentos de otro nivel; sin ninguna sección de una actividad → `'pending'`; la mediación coincide con `latestMediation` (y `MediationHub` usa esa misma función).
- [ ] **Step 4: Tests de `markHistory`, `practiceDays` y `streak`:** serie ordenada por fecha; un intento y un repaso el mismo día cuentan un día; racha de 3 con prácticas ayer, anteayer y hoy; si hoy no hay práctica pero ayer sí, la racha sigue viva; un hueco la rompe; días en hora local (con `vi.stubEnv('TZ', …)` como en M6).
- [ ] **Step 5: Implementar y verificar; commit** (`feat: progress and mock exam marks`).

---

### Task 3: Flujo del simulacro

**Files:**
- Create: `src/features/mock/` — `MockHome.tsx`, `MockStepScreen.tsx`, `useMockExam.ts`, `mockHelpers.ts` (+ tests).
- Modify: `src/app/App.tsx` (rutas `/mock`, `/mock/:mockId`), `src/app/routes.tsx` (entrada "Simulacro" ya existe como próximamente), páginas de sección: `src/features/section/SectionPage.tsx`, `src/features/writing/WritingSectionPage.tsx`, `src/features/speaking/SpeakingSectionPage.tsx` (modo simulacro), i18n.

**Interfaces:**
- Consumes: Task 1 (repositorio, `getInProgressForMock`), las páginas de sección existentes.
- Produces: rutas `/mock/:mockId/step/:index` (abre la sección del paso en modo simulacro); `mockPath(id)`.

- [ ] **Step 1: Tests de `useMockExam`:** empezar crea un simulacro `written` con los cuatro pasos y `current: 0`; con uno abierto no deja crear otro (ofrece continuar o abandonar con confirmación); al terminar la sección de un paso, guarda su `attemptId`, avanza `current` y vuelve a la pantalla del simulacro; tras writing pasa a `oral-pending`; "Hacer ahora la parte oral" → `oral` y abre speaking; "Dejarla para otro día" → sigue `oral-pending`; al terminar speaking → `completed` con `finishedAt`.
- [ ] **Step 2: Tests de abandono:** si la sección del paso se abandona o no se entrega, la pantalla ofrece "Repeat this activity" / "Repetir esta actividad" (nueva sección; `attemptId` reemplazado) y "Count it as not taken" / "Contarla como no presentada" (`absent: true`, avanza).
- [ ] **Step 3: Tests de modo simulacro en las secciones:** la sección se crea con `mockExamId`; al entregar navega a la pantalla del simulacro (no a los resultados sueltos); una sección suelta en curso de la misma actividad no aparece como conflicto ni se descarta; recargar a mitad recupera la sección del paso (vía `getInProgressForMock`).
- [ ] **Step 4: Tests de pantallas:** `/mock` explica las dos partes y "Start" / "Empezar"; la pantalla entre actividades muestra lo hecho, la siguiente actividad y "Continue" / "Continuar"; la entrada del menú "Simulacro" deja de ser "próximamente".
- [ ] **Step 5: Implementar y verificar; commit** (`feat: mock exam flow`).

---

### Task 4: Resultado y lista de simulacros

**Files:**
- Create: `src/features/mock/MockResult.tsx`, `MockList.tsx` (+ tests).
- Modify: `src/features/mock/MockHome.tsx`, i18n.

**Interfaces:**
- Consumes: `mockResult`, `MarkContext` (Task 2); repositorios.
- Produces: `MockList` (lo usa Progreso en la Task 5).

- [ ] **Step 1: Tests:** el resultado muestra las cinco actividades con nota, ✓/✗ respecto a 5, la media y "Apto" / "No apto" / "Pending"; las actividades pendientes enlazan a su corrección (writing: `/writing/attempt/:id`; speaking: `/speaking/attempt/:id`); una actividad no presentada se muestra como tal; al registrar una nota y volver, el resultado se actualiza; `MockList` lista los simulacros recientes con fecha, estado y resultado, y enlaza a cada uno.
- [ ] **Step 2: Implementar y verificar; commit** (`feat: mock exam results`).

---

### Task 5: Panel de progreso

**Files:**
- Create: `src/features/progress/` — `ProgressPage.tsx`, `EstimateCard.tsx`, `MarkChart.tsx` (SVG), `StreakCalendar.tsx`, `VocabSummary.tsx`, `useProgress.ts` (+ tests).
- Modify: `src/app/App.tsx` (ruta `/progress`; la entrada "Progreso" deja de ser próximamente), i18n.

**Interfaces:**
- Consumes: `estimatedResult`, `markHistory`, `practiceDays`, `streak` (Task 2); `MockList` (Task 4); repositorios de intentos y vocabulario; hooks de vocabulario de M6 (contador de hoy).

- [ ] **Step 1: Tests de `useProgress`:** combina intentos y repasos del nivel objetivo; recalcula al cambiar de nivel.
- [ ] **Step 2: Tests de pantalla:** "Today you'd be: …" / "Hoy serías: …" con la actividad que frena; por actividad nota y distancia a 5 y a 6,5 (o "pending"); aviso "There is a newer section waiting for its marks" cuando corresponde; gráfico SVG con una línea por actividad y etiquetas accesibles (`<title>`/tabla alternativa); racha y calendario de las últimas 4 semanas; vocabulario: para hoy, aprendidas y en aprendizaje; lista de simulacros; sin datos → mensajes de estado vacío.
- [ ] **Step 3: Implementar y verificar; commit** (`feat: progress panel`).

---

### Task 6: Exportar e importar el progreso

**Files:**
- Create: `src/data/backup/format.ts` (Zod), `src/domain/backup/merge.ts` (+ tests), `src/data/backup/applyBackup.ts` (memoria + Dexie, transacción), `src/features/settings/BackupSection.tsx` (+ tests).
- Modify: repositorios (lectura/escritura en bloque si hace falta), i18n.

**Interfaces:**
- Produces:
  ```ts
  interface BackupData { settings: Settings; attempts: Attempt[]; mockExams: MockExam[]; vocabCards: VocabCard[]; ownWords: OwnWord[]; reviewLogs: ReviewLog[] }
  interface BackupFile { app: 'mrtiacher'; format: 1; exportedAt: number; data: BackupData }
  function parseBackup(text: string): { ok: true; file: BackupFile } | { ok: false; error: 'invalid-json' | 'not-mrtiacher' | 'unknown-format' | 'invalid-data' };
  interface MergeSummary { added: Record<keyof BackupData, number>; updated: Record<keyof BackupData, number> }
  function mergeBackup(local: BackupData, incoming: BackupData): { merged: BackupData; summary: MergeSummary };
  ```
  - `exportBackup()` descarga `mrtiacher-backup-AAAA-MM-DD.json`. `importBackup(file)` = parse → merge → mostrar resumen → confirmar → escribir todo en una transacción (si algo falla, nada cambia).

- [ ] **Step 1: Tests de `parseBackup`:** JSON roto → `invalid-json`; otro `app` → `not-mrtiacher`; `format: 2` → `unknown-format`; una fila de intento corrupta → `invalid-data` (o se descarta con aviso — elegir y documentar); archivo válido → `ok`.
- [ ] **Step 2: Tests de `mergeBackup`:** cada regla de Global Constraints con un caso (intento completado gana a en curso; abandonado gana a en curso; a igualdad gana el corregido más tarde; tarjeta con `lastReview` más reciente gana; historial unido sin duplicados; ajustes locales conservados y temas unidos); **combinar el resultado otra vez con el mismo archivo no cambia nada** y el resumen da 0 añadidos y 0 actualizados.
- [ ] **Step 3: Tests de aplicación** (memoria y Dexie): todo se escribe en una transacción; si una escritura falla, la base queda como estaba.
- [ ] **Step 4: Tests de pantalla** (sección "Backup" / "Copia de seguridad" en Ajustes): "Export my progress" / "Exportar mi progreso" descarga el archivo; "Import" / "Importar" pide el archivo, muestra el resumen por tipo y la nota de que las palabras propias borradas pueden volver, y solo aplica tras confirmar; errores de archivo con mensaje claro.
- [ ] **Step 5: e2e `e2e/mock-progress.spec.ts`** con `page.clock`: empezar un simulacro, entregar reading y listening (respuestas cualesquiera), pausa entre actividades, recargar y continuar; abandonar writing y contarla como no presentada → resultado no apto; página de Progreso con nota estimada y racha; exportar y volver a importar el mismo archivo (resumen con 0 cambios); 360 px en Progreso.
- [ ] **Step 6: Verificación completa** (línea de `CLAUDE.md`, e2e incluido) y **commit** (`feat: export and import progress`). Después, revisión final de la rama y PR con `Closes` de las seis issues.
