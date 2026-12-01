# Hito 2 — Formato del examen: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fijar el formato vigente de las pruebas de certificación (PEC) de inglés B1 y B2 de la EOI de Andalucía en dos sitios: documentación con fuentes y configuración validada (`content/exam-specs/*.json`). Añadir la lógica pura que calcula la nota de cada actividad, Apto/No apto y qué hay que repetir en septiembre.

**Architecture:** La configuración del examen es contenido como código. Hay un JSON por nivel, validado con un esquema Zod compartido por la app y por un script de CI (`pnpm validate:content`). La lógica de puntuación vive en `src/domain/scoring.ts` como TypeScript puro y solo depende de una `PassRule` declarada en el dominio, no del JSON. Si la normativa cambia, se edita el JSON, no el código (spec §6.1).

**Tech Stack:** Zod 4, tsx (para el script de validación), Vitest. Sin cambios de interfaz de usuario en este hito.

**Spec:** `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§6.1, §6.3, §6.4, §6.6, §7.3, §7.4, hito 2 de §9)

**Fuentes de la investigación** (fuera del repo, en el scratchpad de la sesión; el implementador de la Task 1 las lee):
- `C:/Users/Jorge/AppData/Local/Temp/claude/831ee7136c1bcfec/1277b5be-1bc6-4f2d-b0af-45de0dcad5aa/scratchpad/m2-research-regulations.md`
- `C:/Users/Jorge/AppData/Local/Temp/claude/831ee7136c1bcfec/1277b5be-1bc6-4f2d-b0af-45de0dcad5aa/scratchpad/m2-research-models.md`
- `C:/Users/Jorge/AppData/Local/Temp/claude/831ee7136c1bcfec/1277b5be-1bc6-4f2d-b0af-45de0dcad5aa/scratchpad/m2-research-followup.md` (**manda sobre las otras dos** si hay conflicto)

## Global Constraints

- Las convenciones de `CLAUDE.md` aplican íntegras (TS strict, sin `any`, `src/domain/` puro, Conventional Commits, rama propia y PR con squash).
- **No se copia ningún examen oficial en el repo**: ni textos, ni preguntas, ni audios, ni la guía de corrección (GEC, "solo profesorado"). Solo hechos de formato (números, tipos de tarea, criterios) con su URL de fuente.
- Cada dato de formato en docs y JSON tiene una fuente. Lo que sea una suposición se marca como tal (`assumption` en el JSON, "Suposición" en los docs).
- Mapeo fijo entre las actividades del dominio y las siglas oficiales: `reading` = COMTE, `listening` = COMTO, `writing` = PROCOTE, `speaking` = PROCOTO, `mediation` = MED.
- Valores oficiales (2025/26), comunes a B1 y B2:
  - reading y listening: 3 tareas, 26 ítems (6 + 10 + 10), 1 punto por ítem;
  - writing: 80 (40 + 40);
  - speaking: 200 (2 tareas × 50 × 2 examinadores);
  - mediation: 40 (20 escrita + 20 oral);
  - escala de bandas de rúbrica: `[10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0]`;
  - Apto si cada actividad ≥ 5 y la media de las 5 ≥ 6.5;
  - nota de 0 a 10 con 1 decimal;
  - septiembre: ≥ 6.5 se conserva, < 5 o no presentada es obligatoria, entre 5 y 6.5 es opcional y no puede bajar.
- Valores que dependen del nivel:
  - B1: reading 60 min, writing 60 min (producción 125–150 palabras; coproducción con mediación 100–125);
  - B2: reading 75 min, writing 75 min (150–175 y 125–150 palabras);
  - ambos: listening 45 min, cada audio se escucha 2 veces.

## Review Focus

1. **Media justo en el límite** (p. ej. notas cuya media es exactamente 6.5): debe dar Apto, sin errores de coma flotante. Lo cubre la Task 3.
2. **Puntuación fuera de rango** (negativa, mayor que el máximo, `NaN`): debe lanzar un error claro, nunca convertirse en una nota. Lo cubre la Task 3.
3. **Actividad aún sin corregir** (writing o mediation pendientes de la corrección en claude.ai): el resultado es "pendiente", no "No apto". Lo cubre la Task 3.
4. **Actividad no presentada**: el resultado es No apto y en septiembre esa actividad es obligatoria. Lo cubre la Task 3.
5. **JSON editado a mano con incoherencias** (la suma de tareas no coincide con el máximo de la actividad, `wordsMin > wordsMax`, actividad ausente): `pnpm validate:content` falla en el CI con un mensaje legible que indica el archivo y la ruta del campo. Lo cubre la Task 2.

---

### Task 1: Documentación del formato y ajuste del spec

**Files:**
- Create: `docs/exam-format/README.md`, `docs/exam-format/andalucia-b1.md`, `docs/exam-format/andalucia-b2.md`
- Modify: `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§6.1, §6.3, §6.4)

**Interfaces:**
- Produces: los documentos de referencia que la Task 2 traduce a JSON. Las cifras deben coincidir exactamente con las Global Constraints.

- [ ] **Step 1: Rama.** `git checkout -b feat/exam-format` desde `main` actualizado.
- [ ] **Step 2: `docs/exam-format/README.md`.** Normas comunes de la PEC en Andalucía:
  - marco normativo (RD 1041/2017, Decreto 499/2019, Orden 11/11/2020 art. 21.4, convocatoria anual);
  - estructura en 2 sesiones (escrita: COMTE, COMTO, PROCOTE + MEDTE; oral: PROCOTO + MEDTO, en parejas, 20 min de preparación y 20 de actuación);
  - la mediación es una actividad puntuada aparte, pero la escrita va integrada en la tarea de coproducción y se corrige dos veces (como coproducción /40 y como mediación /20);
  - puntuaciones y conversión a la escala de 10 (marcando como **Suposición** que la fórmula es lineal con 1 decimal, por estar implícita y no publicada);
  - regla de Apto y convocatoria extraordinaria;
  - rúbricas: criterios por actividad y la escala de bandas;
  - penalización de −1 por cada opción extra usada en las tareas de emparejar (según la portada de 2025/26);
  - tabla de fuentes con título, año y URL, citando solo las fuentes oficiales andaluzas;
  - nota explícita de que los exámenes oficiales no se reproducen en el repo.
- [ ] **Step 3: `andalucia-b1.md` y `andalucia-b2.md`.** Una tabla por actividad: tarea, tipo, ítems, distractores, palabras, tiempos, reproducciones y modalidad (individual o pareja), basada en los exámenes ordinarios de 2024–2026 (sin copiar su contenido). Describir cómo se plantean la mediación escrita integrada y la oral: fuente en inglés (email o WhatsApp más infografía; tarjeta con infografía convertida en un "mensaje de voz") y salida en inglés. Incluir una sección "Sin confirmar" con lo que la investigación no pudo verificar.
- [ ] **Step 4: Ajustar el spec.**
  - §6.1: el entregable incluye `docs/exam-format/README.md` y la investigación está hecha.
  - §6.3: los textos fuente de la mediación son en inglés en los exámenes de 2024–2026 (se elimina "a veces en español").
  - §6.4: la mediación oral está confirmada (se elimina la condición "si no la incluye, se elimina").
- [ ] **Step 5: Verificar.** `pnpm format:check` en verde, y cotejar a mano que cada cifra de los tres documentos coincide con las Global Constraints.
- [ ] **Step 6: Commit.** `docs: document EOI Andalucía PEC B1/B2 exam format`

### Task 2: Esquema de la especificación del examen, JSON por nivel y `validate:content`

**Files:**
- Create: `src/content/examSpec.ts`, `src/content/examSpecs.ts`, `content/exam-specs/b1.json`, `content/exam-specs/b2.json`, `scripts/validate-content.ts`
- Modify: `package.json` (dependencia `zod`; devDependency `tsx`; script `validate:content`), `.github/workflows/ci.yml` (paso `pnpm validate:content` tras `typecheck`), `tsconfig.node.json` o el tsconfig apropiado (para que `typecheck` cubra `scripts/*.ts`), `CLAUDE.md` (comando en la lista de verificación)
- Test: `src/content/examSpec.test.ts`, `src/content/examSpecs.test.ts`

**Interfaces:**
- Consumes: `Level`, `LEVELS`, `Activity`, `ACTIVITIES` de `src/domain/types.ts`; `PassRule` de la Task 3. Como la Task 2 va antes, la Task 2 crea `src/domain/scoring.ts` solo con el tipo `PassRule` (ver la Task 3); la Task 3 añade las funciones.
- Produces (`src/content/examSpec.ts`):

```ts
export const TASK_TYPES = [
  'matching',            // asignar ítems a opciones (títulos, fragmentos, hablantes) con distractores
  'gapped-text',         // huecos rellenados desde una lista de frases/fragmentos
  'multiple-choice',     // A/B/C
  'sentence-completion', // respuesta abierta corta (p. ej. una palabra)
  'written-production',
  'written-coproduction-mediation', // tarea integrada: puntúa en writing y en mediation
  'oral-monologue',
  'oral-dialogue',
  'oral-mediation',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const taskSpecSchema: z.ZodType<TaskSpec>;
export interface TaskSpec {
  id: string;                 // único dentro del examen, p. ej. 'reading-1'
  type: TaskType;
  maxScore: number;           // puntos brutos de esta tarea dentro de su actividad
  items?: number;             // tareas por ítems
  distractors?: number;       // opciones sobrantes (matching/gapped-text)
  options?: number;           // multiple-choice: nº de opciones (3)
  maxWordsPerAnswer?: number; // sentence-completion
  penaltyPerExtraAnswer?: number; // matching: puntos restados por cada opción extra usada (1 en 2025/26)
  playCount?: number;         // listening
  wordsMin?: number; wordsMax?: number;                   // escritas
  speakingMinutesMin?: number; speakingMinutesMax?: number; // orales
  mode?: 'individual' | 'pair';
  sharedWith?: string;        // id de la tarea cuyo texto se reutiliza (mediación escrita → writing-2)
  rubric?: { criteria: string[]; markers: 1 | 2 };
  assumption?: string;        // texto si algún dato de esta tarea es una suposición
}

export interface ActivitySpec {
  maxRawScore: number;        // = suma de maxScore de sus tareas (refine)
  durationMinutes: number | null; // null si la duración la fija la sesión oral conjunta
  tasks: TaskSpec[];
}

export interface ExamSpec {
  level: Level;
  validFor: string;           // '2025-2026'
  sources: { title: string; url: string }[]; // ≥ 1, url válida
  rubricBands: number[];      // [10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0]
  passRule: PassRule;
  activities: Record<Activity, ActivitySpec>; // las 5, ni más ni menos
}
export const examSpecSchema: z.ZodType<ExamSpec>;
```

- Produces (`src/content/examSpecs.ts`): `getExamSpec(level: Level): ExamSpec`. Importa los dos JSON estáticamente, los valida con `examSpecSchema.parse` una sola vez (memoizado) y lanza un error si no son válidos.
- Produces: script `validate:content` (`tsx scripts/validate-content.ts`). Valida todos los `content/exam-specs/*.json`. Si hay errores, sale con código 1 e imprime `archivo: ruta.del.campo — mensaje` por cada uno.

- [ ] **Step 1: Instalar** `zod` y, como dependencia de desarrollo, `tsx`.
- [ ] **Step 2: Tests que fallan** (`examSpec.test.ts`), a partir de un objeto válido mínimo construido en el test:
  - `accepts a valid spec`;
  - `rejects when task maxScores do not sum to maxRawScore` (Review Focus 5): el mensaje menciona la actividad;
  - `rejects wordsMin greater than wordsMax`;
  - `rejects a missing activity` (p. ej. sin `mediation`) y `rejects an unknown activity key`;
  - `rejects duplicate task ids across the exam`;
  - `rejects sharedWith pointing to a non-existent task id`;
  - `rejects rubricBands that are not strictly descending within 0–10`;
  - `rejects level 'C1'`.
- [ ] **Step 3: Ejecutar** `pnpm vitest run src/content/examSpec.test.ts`. Debe dar FAIL.
- [ ] **Step 4: Implementar el esquema** con las reglas anteriores (`superRefine` para las comprobaciones cruzadas, con mensajes que incluyan la ruta).
- [ ] **Step 5: Escribir `b1.json` y `b2.json`** a partir de `docs/exam-format/` (Task 1). Valores de las Global Constraints:
  - reading y listening: 3 tareas de 6, 10 y 10 ítems, con el tipo de cada una según el documento de su nivel. Las de tipo `matching` llevan `penaltyPerExtraAnswer: 1`, y las de listening `playCount: 2`;
  - writing: `written-production` 40 y `written-coproduction-mediation` 40, cada una con 4 criterios y 1 corrector;
  - speaking: `oral-monologue` 100 y `oral-dialogue` 100 (`pair`), con 5 criterios y 2 examinadores;
  - mediation: tarea `mediation-written` de tipo `written-coproduction-mediation` con `sharedWith: 'writing-2'` y 20 puntos (2 criterios: Cumplimiento y Estrategias; 1 corrector), y `oral-mediation` con 20 puntos (2 criterios, 2 examinadores, `assumption` que explique que cada examinador aporta 10).
  - `passRule`: `{ scale: 10, decimals: 1, minPerActivity: 5, minMean: 6.5, keepThreshold: 6.5 }`.
- [ ] **Step 6: Tests que fallan** (`examSpecs.test.ts`):
  - `getExamSpec('B1')` y `getExamSpec('B2')` no lanzan error;
  - B1 reading `durationMinutes === 60` y B2 `=== 75`; listening 45 en ambos;
  - writing: B1 `written-production` 125–150 y la coproducción 100–125; B2 150–175 y 125–150;
  - `maxRawScore`: reading 26, listening 26, writing 80, speaking 200 y mediation 40 en ambos niveles;
  - `rubricBands` igual a `[10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0]`.
- [ ] **Step 7: Implementar** `getExamSpec`. Ejecutar `pnpm test`. Debe dar PASS.
- [ ] **Step 8: Script y CI.** Crear `scripts/validate-content.ts`, el script `validate:content` y el paso en `ci.yml`. Comprobar que falla de verdad: alterar temporalmente un `maxScore` en `b1.json`, ejecutar `pnpm validate:content` (debe salir con código 1 y un mensaje con archivo y ruta) y revertir el cambio. Añadir el comando a la lista de verificación de `CLAUDE.md`.
- [ ] **Step 9: Verificar** con `pnpm format:check && pnpm lint && pnpm typecheck && pnpm validate:content && pnpm test && pnpm build`.
- [ ] **Step 10: Commit.** `feat: add validated exam specs for B1 and B2`

### Task 3: Lógica de puntuación (dominio)

**Files:**
- Modify: `src/domain/scoring.ts` (lo crea la Task 2 con `PassRule`)
- Test: `src/domain/scoring.test.ts`

**Interfaces:**
- Consumes: `Activity`, `ACTIVITIES` de `src/domain/types.ts`. Los tests usan una `PassRule` literal, no `getExamSpec`, porque el dominio no importa contenido.
- Produces (`src/domain/scoring.ts`):

```ts
export interface PassRule {
  scale: number;          // 10
  decimals: number;       // 1
  minPerActivity: number; // 5
  minMean: number;        // 6.5
  keepThreshold: number;  // 6.5 (septiembre)
}

/** Puntuación bruta → escala (lineal, redondeo a `decimals`). Lanza RangeError si raw<0, raw>max, max<=0 o no finito. */
export function toScaleMark(raw: number, max: number, rule: PassRule): number;

export type ActivityMark = number | 'absent' | 'pending'; // número ya en escala 0–10
export type ActivityOutcome = 'passed' | 'failed' | 'absent' | 'pending';
export interface ExamResult {
  activities: Record<Activity, { mark: ActivityMark; outcome: ActivityOutcome }>;
  mean: number | null;   // solo si las 5 son numéricas; media exacta redondeada a 2 decimales (solo para mostrar)
  outcome: 'apto' | 'no-apto' | 'pending';
}
/** Lanza RangeError si una nota numérica está fuera de [0, scale]. */
export function computeExamResult(marks: Record<Activity, ActivityMark>, rule: PassRule): ExamResult;

export type RetakeDecision = 'kept' | 'mandatory' | 'optional';
export function planExtraordinary(ordinary: ExamResult, rule: PassRule): Record<Activity, RetakeDecision>;

/** Combina ordinaria y extraordinaria: kept conserva la ordinaria; optional se queda con la mejor; mandatory usa la extraordinaria. */
export function mergeExtraordinary(
  ordinary: ExamResult,
  extraordinary: Partial<Record<Activity, ActivityMark>>,
  rule: PassRule,
): ExamResult;
```

Reglas que la firma no determina:
- `outcome` de `computeExamResult`:
  - si alguna actividad es `'absent'` o tiene una nota numérica menor que `minPerActivity`, el resultado es `'no-apto'`, aunque haya otras pendientes;
  - si no, si alguna es `'pending'`, el resultado es `'pending'`;
  - si no, es `'apto'` cuando la media es igual o mayor que `minMean`.
- **Comparaciones sin errores de coma flotante:** la media **no se redondea** para decidir. Es Apto si `suma ≥ minMean × 5 − 1e-9`; así 6.48 no aprueba y 6.5 exacto sí. Es la interpretación más estricta, porque la normativa no aclara si la media se redondea; documentarla como **Suposición** en `docs/exam-format/README.md`.
- `planExtraordinary`: ≥ `keepThreshold` pasa a `kept`; `'absent'` o < `minPerActivity` pasa a `mandatory`; el resto, `optional`. Lanza un error si la ordinaria tiene actividades `'pending'`.
- `mergeExtraordinary`: si falta una actividad `mandatory` en la extraordinaria, cuenta como `'absent'`.

- [ ] **Step 1: Tests que fallan** (`scoring.test.ts`, con `RULE = { scale: 10, decimals: 1, minPerActivity: 5, minMean: 6.5, keepThreshold: 6.5 }`):
  - `toScaleMark`:
    - `(13, 26)` da `5`, `(26, 26)` da `10`, `(0, 26)` da `0`, `(17, 26)` da `6.5` y `(52, 80)` da `6.5`;
    - Review Focus 2: `(-1, 26)`, `(27, 26)`, `(NaN, 26)` y `(5, 0)` lanzan `RangeError`.
  - `computeExamResult`:
    - las cinco en `6.5` dan `apto` con `mean === 6.5`;
    - Review Focus 1: `[5, 5, 5, 8, 9.5]` da media `6.5` y `apto`; `[5, 5, 5, 8, 9.4]` da media `6.48` y `no-apto` (la media no se redondea para decidir);
    - `[6.6, 6.6, 6.6, 6.6, 6.1]` da media `6.5`, que en coma flotante es 32.5 / 5, y `apto`;
    - una actividad en `4.9` y el resto en `10` da `no-apto` (mínimo por actividad);
    - Review Focus 3: writing `'pending'` y el resto en `8` da `pending` con `mean === null`;
    - Review Focus 4: speaking `'absent'` da `no-apto`; speaking `'absent'` con writing `'pending'` también da `no-apto`;
    - una nota de `10.5` o de `-0.1` lanza `RangeError`.
  - `planExtraordinary`: con `[7, 5.5, 4, 'absent', 6.5]` en el orden de `ACTIVITIES` da `kept, optional, mandatory, mandatory, kept`. Con alguna `'pending'` lanza un error.
  - `mergeExtraordinary`:
    - una actividad `optional` con 5.5 en la ordinaria y 5.0 en la extraordinaria se queda en 5.5 (no puede bajar);
    - con 5.5 y 8 se queda en 8;
    - las `kept` se ignoran aunque vengan en la extraordinaria;
    - si falta una `mandatory`, cuenta como `'absent'` y el resultado es `no-apto`.
- [ ] **Step 2: Ejecutar** `pnpm vitest run src/domain/scoring.test.ts`. Debe dar FAIL.
- [ ] **Step 3: Implementar** según las firmas y las reglas anteriores.
- [ ] **Step 4: Ejecutar** `pnpm test && pnpm lint && pnpm typecheck`. Debe dar PASS.
- [ ] **Step 5: PR.** Hacer commit (`feat: add exam scoring and extraordinary-call rules`), `git push -u origin feat/exam-format`, `gh pr create` (título `feat: milestone 2 exam format`, cuerpo en español terminado con la línea de atribución de Claude Code) y esperar a que el check `ci` quede en verde. La fusión la hace Jorge.
