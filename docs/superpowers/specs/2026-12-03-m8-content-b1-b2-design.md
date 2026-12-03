# Hito 8 — Contenido B1 completo y B2: documento de diseño

- **Fecha:** 2026-12-03
- **Estado:** borrador para aprobación
- **Spec general:** `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§6.1, §6.5, hito 8 de §9)
- **Hitos que reutiliza:** esquemas y validador de contenido (M2–M6), audio Piper y control de nivel CEFR-J (M3), rúbricas y paquetes de corrección (M4–M5), mazos FSRS (M6), simulacros (M7).

## 1. Intención

Que la app sirva de verdad para preparar **los dos exámenes**, en el orden del diseño general: primero **B1 completo**, que es el examen al que Jorge se presenta primero, y después **B2**. Hoy hay contenido B1 para unos 2 simulacros; al terminar el hito habrá 8 simulacros distintos de cada nivel antes de repetir tareas, además de práctica suelta y vocabulario suficiente.

## 2. Objetivos

1. **Tanda 1 — B1 completo**: **8 tareas por hueco del examen**, **16 mazos** de vocabulario y un cambio pequeño en la elección de tareas (§7.5) para que los 8 simulacros no repitan tareas.

   | Hueco (exam spec B1) | Tipo | Hay | Objetivo | Nuevas |
   |---|---|---|---|---|
   | reading-1 | matching | 2 | 8 | 6 |
   | reading-2 | gapped-text | 2 | 8 | 6 |
   | reading-3 | multiple-choice | 2 | 8 | 6 |
   | listening-1 | matching (6 ítems) | 2 | 8 | 6 |
   | listening-2 | matching (10 ítems) | 2 | 8 | 6 |
   | listening-3 | sentence-completion | 2 | 8 | 6 |
   | writing-1 | written-production | 2 | 8 | 6 |
   | writing-2 | written-coproduction-mediation | 2 | 8 | 6 |
   | speaking-1 | oral-monologue | 2 | 8 | 6 |
   | speaking-2 | oral-dialogue | 2 | 8 | 6 |
   | mediation-oral | oral-mediation | 2 | 8 | 6 |
   | vocabulario | mazo de 25 palabras | 8 | 16 | 8 |

   Total: 66 tareas nuevas (18 de ellas con audio) y 8 mazos.

   **Sin repetir hasta agotar** (decisión de Jorge): hoy la elección evita solo las 10 últimas tareas de cada actividad (`RECENT_TASKS = 10` en cinco archivos), así que con 24 tareas por actividad se repetirían antes del 4.º simulacro. Se cambia según §7.5.

2. **Tanda 2 — B2**:
   - **Parte técnica** (antes que el contenido B2):
     1. Rúbrica B2 `content/rubrics/b2.json` (bloques `written` y `oral`, como `b1.json`), con descriptores propios parafraseando las hojas de observación B2 y la tabla de mediación B2.
     2. Conectores B2 `content/connectors/b2.json`.
     3. Comprobar de principio a fin los formatos que B1 no usa: **listening de opción múltiple** (listening-2 B2) y **reading de emparejar con opciones repetibles** ("¿qué hablante dice…?", reading-2 B2, `reusableOptions: true`). El esquema y la vista ya son comunes; se añaden tareas de prueba, tests y e2e, y se arregla lo que falle.
     4. **Velocidad del audio por nivel**: la tabla `LENGTH_SCALE` pasa a depender de nivel y voz. B1 mantiene sus valores (sus audios no cambian); B2 se ajusta a unas 160–180 palabras por minuto.
     5. **Carga del contenido cuando hace falta**: al abrir la app solo se descarga un índice ligero de tareas y mazos; el JSON completo de una tarea o mazo se carga al usarlo.
   - **Contenido B2**: mismo reparto que B1 con los huecos de `content/exam-specs/b2.json` (8 por hueco: 88 tareas) y 16 mazos B2 de 25 palabras.
   - **Mazos B2** (decisión del diseñador): al menos el 60 % de las palabras de cada mazo B2 son de nivel B2 según CEFR-J (lo comprueba el validador, parte técnica); un mazo B2 no repite una palabra (misma `word` y categoría) de un mazo B1; los temas son por nivel (B2 puede tener su propio mazo `home`, `work`…).

3. **Calidad del contenido** (las dos tandas):
   - `pnpm validate:content` pasa (esquema, huecos, ids únicos, control de nivel CEFR-J).
   - Cada lote pasa la **revisión del "examinador EOI"** (agente revisor) contra los modelos oficiales del nivel; los problemas graves y medios se resuelven y hay un segundo pase.
   - **Temas variados**: ningún tema se repite dentro de un mismo hueco, y en lo posible tampoco entre huecos de la misma actividad. Los mazos nuevos cubren temas que aún no tienen mazo.

## 3. No-objetivos

- Pantallas o funciones nuevas para el usuario (salvo arreglos necesarios para los formatos B2 y el cambio de §7.5).
- Convocatoria extraordinaria, mazos de C1, otros idiomas.
- Revisar o reescribir el contenido B1 ya publicado (salvo que la revisión de un lote detecte un fallo).
- Los pendientes menores de M3–M7 que no toquen el código que este hito modifica.

## 4. Anti-objetivos

- Copiar texto de exámenes o materiales oficiales de la Junta (solo se usan como referencia de formato y nivel).
- Contenido con errores de inglés o con un nivel mal calibrado (un "B2" que es B1).
- Cambiar ids ya publicados de tareas o palabras (son claves en IndexedDB).
- Romper el progreso guardado de B1 al cambiar la carga del contenido.
- Regenerar los audios B1 por el cambio de velocidad.

## 5. Restricciones

- Las de `CLAUDE.md`: coste cero, contenido en `content/` validado con Zod, ids `<level>-<activity>-<type>-NNNN`, audio generado solo en local con Piper + ffmpeg, créditos de voces y CEFR-J.
- El contenido lo genera Claude Code en tiempo de desarrollo; sin llamadas a IA en la app.
- Explicaciones y tarjetas solo en inglés y de nivel; interfaz en i18n `en` y `es`.
- Jorge fusiona los PRs (squash).

## 6. Enfoques considerados

- **A. Dos tandas dentro del M8 (elegido por Jorge).** Un solo diseño; tanda 1 (contenido B1) y tanda 2 (técnica B2 y contenido B2), cada una con su plan. B1 completo llega pronto al móvil y los PRs son revisables. Contra: el detalle de B2 se fija ahora y puede requerir retoques al planificar la tanda 2.
- **B. Todo en un plan y un PR.** Más simple de gestionar, pero el PR sería enorme y B1 no llegaría hasta terminar B2.
- **C. Partir en dos hitos (M8 B1, M9 B2).** Más limpio, pero cambia la estructura de hitos del diseño y del tablero.

Volumen: Jorge eligió **8 por hueco** (frente a la propuesta inicial de 5) para B1 y el mismo reparto para B2.

## 7. Diseño

### 7.1 Organización del trabajo

- **Tanda 1:** un plan (`docs/superpowers/plans/2026-12-03-m8-b1-content.md`), **un issue y un PR para el cambio de §7.5** (`feat/no-repeat-tasks`) y **un issue y un PR por actividad** (reading, listening, writing, speaking + mediación oral, vocabulario), en ramas `content/b1-<actividad>-02`. Los PRs de contenido son independientes y pueden fusionarse en cualquier orden. Este documento de diseño va en el PR del plan de la tanda 1 o en el primero de contenido (a criterio del constructor).
- **Tanda 2:** su propio plan, escrito **después** de cerrar la tanda 1 para incorporar lo aprendido. Primero un PR técnico (`feat/b2-support`, puntos 1–5 de §2.2), después los PRs de contenido B2 por actividad (`content/b2-<actividad>-01`).
- Todos los issues en el milestone `M8 · Contenido B1/B2`, con etiqueta de tipo (`content` o `feature`) y de área.

### 7.2 Producción de contenido (por lote)

1. Generar las tareas siguiendo los esquemas de `src/content/` y el formato del hueco en la exam spec, con ids consecutivos a los existentes (p. ej. `b1-reading-matching-0003` … `0008`).
2. Listening: escribir el guion con voces de `docs/content/voices.md` y `pnpm generate:audio`; comprobar duración y palabras por minuto.
3. `pnpm validate:content` hasta que pase; las palabras fuera de nivel se cambian o, si son propias del examen, van a `allowedWords` con justificación en el PR.
4. Revisión del examinador EOI y segundo pase.
5. Actualizar el estado del `README.md` (recuento de contenido).
6. Verificación completa de `CLAUDE.md` antes del PR.

Temas ya usados en B1 (no repetir en el mismo hueco): reading — housing, health, work, environment, technology, travel; listening — local events, shopping, education, culture, food, animals; writing — family, money, sport, volunteering; speaking — friendship, weather and seasons, music, gifts; mediación oral — transport, summer camps. Mazos: home, work, health, travel, technology, environment, free-time, food.

### 7.3 Carga del contenido cuando hace falta (tanda 2)

- **Índice ligero** cargado al inicio: para cada tarea `id`, `level`, `activity`, `slot`, `type`, `topic`; para cada mazo `id`, `level`, `topic`, `title` y número de palabras. Es lo que necesitan la selección de tareas, los simulacros, las listas y los ajustes de temas.
- **Carga del JSON completo** (tarea o mazo) bajo demanda, en un trozo aparte por archivo, con validación Zod al cargarlo, como hoy.
- Las pantallas que hoy leen el catálogo de forma síncrona pasan a una lectura asíncrona con estado de carga (las tareas sueltas, las secciones, los simulacros, la corrección, vocabulario y progreso). La interfaz sigue usando solo el catálogo y `useRepositories()`.
- El service worker debe precachear los trozos de contenido para que la app siga funcionando sin conexión (lo comprueba `pnpm check:pwa`).
- Objetivo medible: el trozo de entrada no crece con el número de tareas; el índice de ~200 tareas y ~32 mazos ocupa unos pocos kB comprimidos.

### 7.4 Velocidad del audio por nivel (tanda 2)

`LENGTH_SCALE` pasa de `voz → valor` a `nivel → voz → valor`. Los valores B1 se copian tal cual; como el valor forma parte de `scriptHash`, los audios B1 no cambian. Los de B2 se calibran con 1–2 tareas de prueba para unas 160–180 palabras por minuto. Se actualiza la sección de audio de `CLAUDE.md`.

### 7.5 Sin repetir tareas hasta agotar el hueco (tanda 1)

- La regla pasa a ser **por hueco**: al elegir la tarea de un hueco (práctica suelta, sección o simulacro), se prefieren las tareas de ese hueco que no se han hecho desde la última vez que se usaron todas; si todas se han hecho, la menos reciente.
- Para ello la ventana de "recientes" deja de ser un número fijo de 10: se piden al menos tantos intentos recientes como tareas tiene la actividad en el nivel (o una consulta equivalente), y las cinco constantes `RECENT_TASKS` (`ActivityHome`, `useSectionStart`, `SpeakingHome`, `SpeakingSectionPage`, `WritingHome`) se sustituyen por una sola fuente.
- `pickOne` en `src/domain/taskSelection.ts` ya implementa "fresca al azar, si no la menos reciente"; el cambio está en cuántos intentos recientes recibe. Tests: con 8 tareas por hueco, 8 secciones/simulacros seguidos no repiten ninguna tarea.

## 8. Lo que queda al constructor

- Temas concretos de cada tarea y mazo, con las reglas de §2.3.
- Número de lotes y agentes en paralelo dentro de cada PR, y orden de los PRs.
- Forma exacta de la ventana de recientes de §7.5 (límite calculado o consulta por hueco).
- Mecanismo exacto del índice ligero (importar solo campos del JSON con `import.meta.glob`, un índice generado por script, etc.) y forma de la API asíncrona del catálogo.
- Valores exactos de `LENGTH_SCALE` para B2.
- Qué pendientes menores de M3–M7 se arreglan de paso, siempre dentro del código que se toca.
- Reparto de voces y acentos en los audios (dentro de las voces documentadas).

## 9. Riesgos y foco de revisión

- **Nivel mal calibrado**, sobre todo en B2: el control CEFR-J solo mira vocabulario y longitud de frase; la revisión del examinador debe mirar estructura, tareas y distractores.
- **Respuestas ambiguas** en emparejar y opción múltiple (dos opciones defendibles): el revisor resuelve cada ítem por su cuenta y compara con la clave.
- **Carga asíncrona**: estados de carga y errores en todas las pantallas que hoy leen síncrono; simulacros y secciones a medias que se reanudan; funcionamiento sin conexión.
- **Volumen de los PRs de contenido**: cada uno añade 18–24 archivos; la revisión debe ser por muestras y con el validador.
