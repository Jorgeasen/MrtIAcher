# Hito 6 — Vocabulario con repaso espaciado: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repaso espaciado de vocabulario B1/B2 con FSRS: mazos por tema, tarjetas de reconocer y de producir, sesión diaria con límite de nuevas, y palabras añadidas desde la revisión de reading y listening (de mazo o propias). Incluye un primer lote B1.

**Architecture:**
- Un envoltorio de dominio puro alrededor de `ts-fsrs` (`src/domain/vocab/`) es lo único que importa la librería.
- Los mazos son JSON validados con Zod en `content/<level>/vocabulary/`.
- Las tarjetas, las palabras propias y el historial se guardan en un repositorio nuevo (memoria + Dexie `version(4)`).
- Las pantallas viven en `src/features/vocabulary/`.
- Las palabras tocables se añaden a la revisión existente de reading y listening.

**Tech Stack:** el existente más **`ts-fsrs@6.0.0`** (MIT; versión fijada exacta, publicada el 2026-10-28; la 6.0.1 es de hace menos de dos semanas). Jorge aprobó instalarlo.

**Spec:** `docs/superpowers/specs/2026-12-02-m6-vocabulary-design.md` (manda), más el spec general y `CLAUDE.md`.

**Dos PRs:**
- **PR A:** Tasks 1–5 en `feat/vocabulary` (ya contiene el diseño y este plan). PR `feat: milestone 6 vocabulary with spaced repetition`.
- **PR B:** Task 6 en `content/b1-vocabulary-01`, desde `main` tras fusionar PR A. PR `feat: first B1 vocabulary decks`.

Ambas con el milestone `M6 · Vocabulario` y `Closes #N`. Las fusiona Jorge.

## Global Constraints

- `CLAUDE.md` íntegro: `src/domain/` puro; la UI sin Dexie; todo texto visible por i18n en/es; `HashRouter`; sin scroll horizontal a 360 px; TS strict sin `any`; Conventional Commits; reglas de la capa de datos (contrato compartido, `version(N+1)` con prueba de migración, `db.transaction('rw', …)`).
- **`ts-fsrs` solo se importa en `src/domain/vocab/fsrs.ts`.** Parámetros por defecto de la librería.
- **Valoraciones:** 1 Otra vez, 2 Difícil, 3 Bien, 4 Fácil.
- **Desbloqueo de producir:** estabilidad FSRS de la tarjeta de reconocer ≥ **7** días.
- **Límite diario:** `newPerDay` por defecto **10**; las palabras añadidas por el usuario desde ejercicios **no cuentan** y entran aunque su tema no esté activo; las tarjetas de producir desbloqueadas **sí cuentan** y van antes que las nuevas de los mazos.
- **Temas activos por defecto: ninguno.** La primera vez se pide elegir.
- **"Hoy"** se calcula en la hora local del dispositivo.
- **Ids:** mazos `<level>-vocabulary-deck-NNNN` (archivo `<id>.json`); palabras `<level>-word-<palabra>-<categoría>` (minúsculas, guiones), únicas entre todos los mazos; **nunca se renombran**.
- **Comprobación al producir:** sin distinguir mayúsculas, espacios repetidos ni apóstrofos rectos/curvos; acepta `answer` y `accepted` (y `word` en palabras propias).
- **Borrar palabra propia** borra sus tarjetas y su historial; palabras que desaparecen de un mazo conservan tarjetas e historial pero no entran en sesiones.
- Contenido en inglés + traducción al español; definiciones propias (no copiadas de diccionarios).

## Review Focus

1. **Migración a `version(4)`:** intentos, ajustes y grabaciones intactos. → Task 3.
2. **Medianoche y zona horaria:** una sesión que cruza la medianoche no duplica ni pierde tarjetas, y el contador de nuevas de "hoy" se reinicia a la hora local. → Task 1 (`buildSession`) y Task 3 (consulta de nuevas de hoy).
3. **Errata al producir:** "Ha sido una errata" cuenta como Difícil y nunca deja la tarjeta como fallada. → Task 4.
4. **Textos largos con palabras tocables:** accesibles por teclado sin cientos de paradas de tabulador (un solo control "Añadir palabras" que activa el modo de tocar), y sin scroll horizontal a 360 px. → Task 5.
5. **Palabra propia sin frase:** nunca genera tarjeta de producir. → Tasks 1 y 5.

---

### Task 1: Dominio de repaso (FSRS)

**Files:**
- Modify: `package.json` / `pnpm-lock.yaml` (añadir `ts-fsrs` exacto `6.0.0`).
- Create: `src/domain/vocab/fsrs.ts`, `src/domain/vocab/types.ts`, `src/domain/vocab/session.ts`, `src/domain/vocab/answer.ts` (+ tests).

**Interfaces:**
- Produces:
  ```ts
  type Rating = 1 | 2 | 3 | 4;
  type CardKind = 'recognise' | 'produce';
  interface FsrsState { due: number; stability: number; difficulty: number; elapsedDays: number;
    scheduledDays: number; reps: number; lapses: number; state: 0 | 1 | 2 | 3; lastReview?: number }
  interface VocabCard { id: string; wordId: string; kind: CardKind; source: 'deck' | 'own';
    fsrs: FsrsState; createdAt: number; introducedAt?: number }   // introducedAt: primera vez que se mostró
  interface ReviewLog { id: string; cardId: string; wordId: string; kind: CardKind; rating: Rating; reviewedAt: number; elapsedMs?: number }
  function newFsrsState(now: number): FsrsState;
  function reviewCard(card: VocabCard, rating: Rating, now: number): { card: VocabCard; log: Omit<ReviewLog, 'id' | 'elapsedMs'> };
  function shouldUnlockProduce(recognise: VocabCard): boolean;      // stability >= 7
  interface SessionInput { cards: readonly VocabCard[]; userAddedWordIds: ReadonlySet<string>;
    activeDeckWordIds: readonly string[]; introducedToday: number; newPerDay: number; now: number }
  function buildSession(input: SessionInput): { due: VocabCard[]; fresh: VocabCard[] };   // fresh: tarjetas nuevas a crear/mostrar
  function checkTypedAnswer(input: string, answers: readonly string[]): boolean;
  function startOfLocalDay(now: number): number;
  ```

- [ ] **Step 1:** Instalar `ts-fsrs@6.0.0` (exacto) y comprobar que `pnpm build` sigue en verde.
- [ ] **Step 2: Tests de `fsrs.ts`:** una tarjeta nueva revisada con 3 (Bien) queda con `due` posterior a `now` y `reps: 1`; con 1 (Otra vez) queda con `due` cercano (< 1 día); ida y vuelta `FsrsState` ↔ tarjeta de `ts-fsrs` sin pérdida (fechas como epoch ms); `shouldUnlockProduce` falso con estabilidad 6.9 y verdadero con 7.
- [ ] **Step 3: Tests de `buildSession`:** vencidas ordenadas de más atrasada a menos; con `newPerDay: 10` e `introducedToday: 8` solo entran 2 nuevas; las de producir desbloqueadas van antes que las nuevas de mazo dentro del límite; las añadidas por el usuario (`userAddedWordIds`) entran siempre sin contar; una palabra no aparece con sus dos tipos en la misma sesión; tarjetas de palabras que ya no están en ningún mazo (ni son propias) no entran.
- [ ] **Step 4: Tests de `checkTypedAnswer` y `startOfLocalDay`:** "Reliable " = "reliable"; "don’t" = "don't"; variante `accepted` aceptada; "relyable" rechazado; `startOfLocalDay` devuelve medianoche local.
- [ ] **Step 5: Implementar** (solo `fsrs.ts` importa `ts-fsrs`).
- [ ] **Step 6: Verificar y commit** (`feat: spaced repetition domain on ts-fsrs`).

---

### Task 2: Modelo de contenido de los mazos

**Files:**
- Create: `src/content/vocabularyDeck.ts` (+ test), `src/content/vocabulary.ts` (carga), `src/domain/lemma.ts` (+ test), fixtures `src/test/fixtures/vocabulary/`.
- Modify: `scripts/lib/cefrLevel.ts` (reutilizar `lemmaCandidates`/`tokenize` desde `src/domain/lemma.ts`), `scripts/lib/validateContent.ts` (+ test), `src/content/contentCatalog.ts` si el glob lo alcanza (la carpeta `vocabulary/` no debe leerse como tareas).

**Interfaces:**
- Produces:
  ```ts
  interface DeckWord { id: string; word: string; partOfSpeech: 'noun'|'verb'|'adjective'|'adverb'|'phrase'|'other';
    definition: string; translation: string; example: string; answer: string; accepted?: string[] }
  interface VocabularyDeck { id: string; level: Level; topic: string; title: string; source: { origin: 'original'; author: string; reviewedBy?: string }; words: DeckWord[] }
  const vocabularyDeckSchema: z.ZodType<VocabularyDeck>;
  function getDecks(level: Level): VocabularyDeck[];
  function findDeckWord(level: Level, surface: string): DeckWord | undefined;   // usa lemmaCandidates
  // src/domain/lemma.ts: lemmaCandidates(word): string[]; tokenize(...) movidos aquí sin cambios de comportamiento
  ```

- [ ] **Step 1: Tests de esquema:** `example` con 0 o 2 huecos `___` falla; id de palabra que no sigue `<level>-word-<palabra>-<categoría>` falla; `answer` vacío falla.
- [ ] **Step 2: Tests del validador:** ids de palabra duplicados entre dos mazos → error; archivo que no se llama `<id>.json` → error; palabra por encima del nivel del mazo según CEFR-J → error (salvo `allowedWords` del mazo); la carpeta `vocabulary/` no la lee el catálogo de tareas.
- [ ] **Step 3: Tests de `findDeckWord`:** "relied" encuentra `rely`; "Companies" encuentra `company`; palabra ausente → `undefined`.
- [ ] **Step 4: Implementar**, moviendo `lemmaCandidates`/`tokenize` a `src/domain/lemma.ts` (los tests de `cefrLevel` siguen pasando).
- [ ] **Step 5: Verificar y commit** (`feat: vocabulary deck content model`).

---

### Task 3: Datos de vocabulario y ajustes

**Files:**
- Create: `src/data/vocab.ts` (interfaz + `sanitize*`), `src/data/memory/vocabRepository.ts`, `src/data/dexie/vocabRepository.ts`, `src/data/vocabRepository.contract.ts`.
- Modify: `src/data/repositories.ts`, `src/data/dexie/db.ts` (`version(4)`), `src/data/settings.ts` (+ tests), migraciones.

**Interfaces:**
- Consumes: `VocabCard`, `ReviewLog`, `startOfLocalDay` (Task 1).
- Produces:
  ```ts
  interface OwnWord { id: string; level: Level; word: string; translation: string; definition?: string;
    example?: string; answer?: string; createdFrom: { activity: 'reading' | 'listening'; taskId: string }; createdAt: number }
  interface VocabRepository {
    listCards(): Promise<VocabCard[]>;
    saveCard(card: VocabCard): Promise<void>;
    review(card: VocabCard, log: ReviewLog): Promise<void>;          // guarda tarjeta + log en una transacción
    countIntroducedSince(since: number): Promise<number>;
    listOwnWords(): Promise<OwnWord[]>;
    saveOwnWord(word: OwnWord): Promise<void>;
    deleteOwnWord(id: string): Promise<void>;                        // borra palabra, sus tarjetas y su historial
    listLogs(since?: number): Promise<ReviewLog[]>;
  }
  ```
  - `Settings` añade `vocab: { newPerDay: number; activeTopics: Partial<Record<Level, string[]>>; userAddedWordIds: string[] }` con `newPerDay` 10 (entero 1–50), `activeTopics` vacío por defecto.
  - Dexie `version(4)`: `vocabCards: '&id, wordId, kind, [fsrs.due]'`(o índice equivalente sobre `due`), `ownWords: '&id'`, `reviewLogs: '&id, cardId, wordId, reviewedAt'`.

- [ ] **Step 1: Contrato** (memoria y Dexie): `review` guarda tarjeta y log juntos (si falla uno, no queda ninguno); `countIntroducedSince(startOfLocalDay(now))` cuenta solo las introducidas desde esa hora; `deleteOwnWord` borra la palabra, sus tarjetas y sus logs y no toca los de otras palabras; los saneados rechazan valoraciones fuera de 1–4 y estados FSRS no finitos.
- [ ] **Step 2: Ajustes:** `sanitizeSettings` sin `vocab` → valores por defecto; `newPerDay: 0` o `999` → 10; temas no string descartados.
- [ ] **Step 3: Migración** de una base en versión 3 (intentos, ajustes, grabaciones) a la 4 con todo igual y las tablas nuevas vacías.
- [ ] **Step 4: Implementar y verificar; commit** (`feat: vocabulary data and settings`).

---

### Task 4: Pantallas de vocabulario

**Files:**
- Create: `src/features/vocabulary/` — `VocabularyHome.tsx`, `TopicPicker.tsx`, `ReviewSession.tsx`, `RecogniseCard.tsx`, `ProduceCard.tsx`, `OwnWordsList.tsx`, `useVocabSession.ts` (+ tests).
- Modify: `src/app/App.tsx` (rutas `/vocabulary`, `/vocabulary/review`), `src/features/home/HomePage.tsx` (contador), `src/features/settings/` (palabras nuevas al día), i18n.

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: `useDueCount(): number | undefined` (portada y Vocabulario).

- [ ] **Step 1: Tests de `useVocabSession`** (repos en memoria, reloj fijo): construye la sesión con `buildSession`; crea al vuelo las tarjetas nuevas (`introducedAt = now`); al puntuar guarda tarjeta + log; al reconocer con estabilidad ≥ 7 crea la tarjeta de producir (que entra en sesiones posteriores); un fallo al guardar muestra aviso y no avanza.
- [ ] **Step 2: Tests de pantallas:**
  - Vocabulario sin temas activos → selector de temas ("Choose the topics you want to learn" / "Elige los temas que quieres aprender") y se guardan en ajustes.
  - Con temas: "N cards for today" y botón de repasar; lista de temas con interruptor y progreso (aprendidas/total); lista de palabras propias con editar y borrar (con confirmación).
  - Reconocer: palabra, categoría y ejemplo; "Show meaning"; definición y traducción; cuatro botones de valoración (en/es).
  - Producir: definición en inglés (o traducción si es palabra propia sin definición) y frase con hueco; campo de texto; acierto → Bien/Fácil; fallo → respuesta correcta y Otra vez, o "It was a typo" → Difícil.
  - Fin de sesión con resumen. Portada con el contador. Ajustes con palabras nuevas al día.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar y commit** (`feat: vocabulary review screens`).

---

### Task 5: Añadir palabras desde los ejercicios

**Files:**
- Create: `src/features/vocabulary/WordPicker.tsx`, `AddWordDialog.tsx` (+ tests).
- Modify: `src/features/tasks/TaskReview.tsx` (mostrar el texto de reading en la revisión; activar palabras tocables en texto y transcripción), i18n.

**Interfaces:**
- Consumes: `findDeckWord`, `tokenize`, `VocabRepository`, ajustes (`userAddedWordIds`).

- [ ] **Step 1: Tests:**
  - la revisión de reading muestra el texto (párrafos; en gapped-text con los huecos rellenos con las frases correctas; en matching los párrafos);
  - un botón "Add words" / "Añadir palabras" activa el modo de tocar (sin él, las palabras no son controles);
  - tocar "relied" de un mazo → diálogo "Add to my reviews" y se añade su id a `userAddedWordIds`;
  - tocar una palabra fuera de los mazos → formulario de palabra propia con la palabra, la frase con `___` en la forma tocada y `answer` = forma tocada; la traducción es obligatoria; guardar crea la palabra y la tarjeta de reconocer (y la de producir no hasta desbloquearse);
  - palabra propia sin frase nunca crea tarjeta de producir;
  - a 360 px, sin scroll horizontal.
- [ ] **Step 2: Implementar.**
- [ ] **Step 3: Verificación completa** (línea de `CLAUDE.md`) y **commit** (`feat: add words to vocabulary from exercise reviews`). Después, revisión final y PR A con `Closes` de las Tasks 1–5.

---

### Task 6: Primer lote de mazos B1 y e2e

Rama `content/b1-vocabulary-01` desde `main` tras fusionar PR A.

**Files:**
- Create: `content/b1/vocabulary/b1-vocabulary-deck-0001.json` … `-0008.json`, `e2e/vocabulary.spec.ts`.
- Modify: `README.md` (estado).

- [ ] **Step 1: Mazos:** 8 temas × 25 palabras (≈200) de nivel B1, útiles para los temas del examen (casa, trabajo, salud, viajes, tecnología, medio ambiente, tiempo libre, comida; ajustable). Cada palabra con definición propia en inglés, traducción al español, ejemplo natural con un hueco y `accepted` cuando haya variantes (británica/americana). `source.author: "Claude Code"`.
- [ ] **Step 2: `pnpm validate:content`** hasta que pase.
- [ ] **Step 3: Revisión del examinador EOI** (la hace el controlador): nivel, utilidad para el examen, definiciones correctas y propias, traducciones exactas, ejemplos naturales con un único hueco inequívoco; Must y Should resueltos; segundo pase.
- [ ] **Step 4: e2e `vocabulary.spec.ts`:** primera visita → elegir temas; sesión con `page.clock` (reconocer con valoración; avanzar 8 días; producir con acierto y con "errata"); añadir una palabra desde la revisión de un reading (de mazo) y una propia desde un listening; contador en la portada; 360 px en producir.
- [ ] **Step 5: README** y verificación completa (e2e dos veces). **PR B** con `Closes` de la issue de la Task 6.
