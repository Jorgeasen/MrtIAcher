# Hito 3 — Reading y listening: documento de diseño

- **Fecha:** 2026-12-01
- **Estado:** borrador para aprobación
- **Spec general:** `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§6.2, §7, hito 3 de §9)
- **Formato oficial:** `docs/exam-format/` y `content/exam-specs/*.json` (hito 2)

## 1. Intención

Que Jorge pueda **practicar reading y listening** con tareas iguales en tipo, tamaño y reglas a las de la PEC de la EOI de Andalucía, en el PC y en el móvil, con corrección inmediata y explicaciones. Es el primer hito que la app se puede usar de verdad, así que incluye un primer lote de contenido B1.

## 2. Objetivos

- Dos modos al entrar en Reading o en Listening, a elegir en cada sesión:
  - **Practicar una tarea:** elegir un tipo de tarea o "Sorpréndeme". Corrección y explicaciones al terminar la tarea. Sin cronómetro obligatorio.
  - **Sección completa:** las 3 tareas seguidas con el tiempo oficial, sin corrección hasta el final. El resultado sale como en la EOI: aciertos sobre 26, nota sobre 10 y si se supera el mínimo de 5.
- Los 4 tipos de tarea objetivos del examen: `matching`, `gapped-text`, `multiple-choice` y `sentence-completion`.
- Listening con audio pregenerado y transcripción tras corregir:
  - en práctica, **escuchas libres con contador visible** ("Escuchado 3 veces · en el examen serían 2");
  - en sección completa, **2 escuchas como máximo** (`playCount` de la configuración del examen).
- Guardar cada intento y mostrar los **últimos resultados** en la pantalla de entrada de cada actividad.
- **Primer lote de contenido B1:** **2 tareas por cada hueco** de la sección (reading-1..3 y listening-1..3), es decir, 6 tareas de reading y 6 de listening con audio. Los temas son distintos dentro de cada actividad, para que cualquier combinación de sección cumpla la regla de no repetir tema.

## 3. No-objetivos

- Contenido B2 (si el nivel objetivo es B2, se muestra "Contenido B2 en camino").
- El panel de progreso global y los simulacros de examen completo (hito 7). Este hito solo guarda los intentos y muestra los últimos.
- Tolerancia a faltas de ortografía en las respuestas abiertas.
- Generación de contenido en tiempo de ejecución (sin IA en la app, spec §5).

## 4. Anti-objetivos

- Tareas que no respeten el tamaño oficial (6/10/10 ítems, distractores) o las reglas (2 escuchas, −1 por respuesta de más).
- Una sección que se pueda "hacer trampa" sin querer: ver la corrección o la transcripción antes de terminar, o pausar el cronómetro sin que quede reflejado.
- Arrastrar y soltar como única forma de responder (inaccesible y torpe en el móvil).
- Perder un intento a medias por recargar la página o por una actualización de la app.

## 5. Decisiones tomadas en la conversación

| Decisión | Quién |
|---|---|
| Dos modos, práctica de tarea y sección completa, a elegir al entrar | Jorge (propuesta aceptada) |
| Escuchas libres con contador en práctica; 2 escuchas en sección | Jorge |
| Enfoque A: una tarea por archivo; las secciones se componen a partir de la configuración del examen | Jorge |
| Respuestas de una palabra: sin distinguir mayúsculas, espacios ni puntuación, más una lista de variantes válidas por ítem; sin tolerancia a faltas | Propuesta del diseñador, aceptada |
| −1 por respuesta de más también en práctica, con aviso | Propuesta del diseñador, aceptada |
| Nivel según Ajustes; B2 sin contenido muestra un mensaje | Propuesta del diseñador, aceptada |
| Primer lote: 2 secciones de reading y 2 de listening, B1 | Propuesta del diseñador, aceptada |
| Audios con Piper instalado en el PC de Jorge mediante un script, avisando antes de cada descarga | Propuesta del diseñador, aceptada |
| Responder tocando o con teclado, nunca solo arrastrando | Propuesta del diseñador, aceptada |
| Sección de listening con **flujo guiado como el examen**: la app hace de examinador (lectura → audio → 2.ª escucha → repaso → tarea siguiente), sin pausar ni reescuchar | Jorge |
| Sección de reading: navegación libre entre las 3 tareas durante los 60 min | Decisión del diseñador |
| Un solo intento en curso por actividad (práctica o sección) | Decisión del diseñador |

## 6. Enfoques considerados

| Enfoque | A favor | En contra | Decisión |
|---|---|---|---|
| **A) Una tarea por archivo; las secciones se montan con la configuración del examen** | Cada tarea sirve para práctica y para secciones; PRs de contenido pequeñas; si cambia el formato, se cambia la configuración | Las secciones no se equilibran a mano en dificultad (se mitiga evitando repetir temas) | **Elegido** |
| B) Una sección por archivo, como un examen real | Coherencia de cada sección | Para ampliar un tipo de tarea hay que escribir secciones enteras; archivos y revisiones pesados; frágil ante cambios de formato | Descartado |
| C) Tareas sueltas más secciones predefinidas opcionales | Lo mejor de ambos | Una pieza más que mantener sin beneficio hasta tener mucho contenido; se puede añadir encima de A en el futuro | Descartado por ahora |

## 7. Diseño

### 7.1 Contenido: una tarea por archivo

Ruta: `content/<nivel>/<actividad>/<id>.json`, con id `<nivel>-<actividad>-<tipo>-NNNN` (p. ej. `content/b1/reading/b1-reading-matching-0001.json`; el id es único en todo el repo). Cada archivo se valida con Zod (esquema nuevo en `src/content/`) dentro de `pnpm validate:content`.

Campos comunes:
- `id`, igual al nombre del archivo sin extensión;
- `level` y `activity` (`reading` o `listening`), que deben coincidir con la ruta;
- `type`, que debe ser uno de los 4 tipos objetivos;
- `slot`: el id de la tarea en la configuración del examen que esta tarea puede ocupar (p. ej. `reading-1`). Su tipo, número de ítems y distractores **deben coincidir** con esa tarea de la configuración, y la validación lo comprueba;
- `topic`: etiqueta de tema, que sirve para no repetir temas en una sección;
- `title`;
- `instructions`, en inglés, con el estilo de las instrucciones oficiales (sin copiarlas);
- `source`: `{ origin: "original", author: "Claude Code", reviewedBy?: string }`.

Por tipo:
- **matching:**
  - los ítems (párrafos, fragmentos o afirmaciones);
  - las opciones (títulos, frases o hablantes), con su id de letra;
  - la clave (ítem → opción);
  - `reusableOptions: boolean`: cuando es `true`, una misma opción vale para varios ítems (caso "elige el hablante A–E"); cuando es `false`, cada opción se usa como mucho una vez y las sobrantes son distractores.
- **gapped-text:** el texto con marcadores de hueco, las frases candidatas (incluidas las sobrantes) y la clave (hueco → frase).
- **multiple-choice:** las preguntas, cada una con 3 opciones y la correcta.
- **sentence-completion:** las frases con hueco, `answers` (lista de variantes válidas por ítem) y el máximo de palabras (de `maxWordsPerAnswer` de la configuración).
- **Cada ítem** lleva una `explanation` en inglés sencillo (spec §6.8), que cite la parte del texto o del audio que justifica la respuesta.
- **Reading:** `text`, o `paragraphs` en matching de títulos.
- **Listening:**
  - `script`: los turnos de habla con el hablante y su voz;
  - `audio`: la ruta del archivo generado;
  - `durationSeconds`;
  - la transcripción se deriva del guion.

**Ejemplo de ítem con su explicación** (para que el constructor entienda el nivel de detalle esperado):

```json
{ "id": "3", "prompt": "Why did Sara move to Cork?", "options": { "A": "...", "B": "...", "C": "..." },
  "answer": "B", "explanation": "Paragraph 2: 'I took the job because ...' — the reason is work, not family." }
```

### 7.2 Penalización por respuesta de más

Se fija la semántica que el hito 2 dejó abierta, y se documenta en `docs/exam-format/README.md` y en el comentario de `TaskSpec.penaltyPerExtraAnswer`:
- **Una "respuesta de más"** es dar más de una respuesta en un ítem, o, en matching y gapped-text sin opciones reutilizables, usar una misma opción en más ítems de los que admite la clave.
- **Cada respuesta de más resta `penaltyPerExtraAnswer` puntos** de la tarea. La puntuación de una tarea nunca baja de 0.
- **Interfaz:** la app **avisa** al usarse una opción ya asignada, pero **lo permite**, igual que el papel lo permite.
- **Cómo se cuenta:** si una opción no reutilizable aparece en k ítems, son k − 1 respuestas de más. Cada ítem puntúa si su respuesta coincide con la clave, así que el ítem cuya clave es esa opción **sigue puntuando**. Después se resta la penalización.
- **B1 reading-2 (gapped-text):** añadir `penaltyPerExtraAnswer: 1` y `distractors: 2`. Son 12 frases candidatas para 10 huecos, según el modelo de 2026, con `assumption` porque el modelo de 2019/20 tenía 1.
- **`reusableOptions`:** es `false` por defecto. Solo es `true` en **B2 reading-2 (elegir hablante)**, con `options: 5`, para lo que se amplía el esquema de `TaskSpec` y `options` deja de ser exclusivo de multiple-choice. En las tareas reutilizables no hay respuestas de más por repetir opción.
- **Nota de la sección:** se calcula con la suma de los puntos ya penalizados de las 3 tareas (cada una con mínimo 0) sobre 26. Los resultados muestran por separado los aciertos y las penalizaciones.

### 7.3 Corrección (dominio)

Lógica pura en `src/domain/`, sin React ni contenido:
- `scoreTask(task, answers, rule)`: aciertos, respuestas de más, penalización, puntos (mínimo 0) y detalle por ítem (correcto / incorrecto / sin responder / respuesta de más);
- `normalizeAnswer(text)` para sentence-completion: pasar a minúsculas, recortar espacios, colapsar los espacios internos y quitar la puntuación de los extremos. Se compara contra las variantes normalizadas. Una respuesta que supere el máximo de palabras es incorrecta;
- la nota de sección se calcula con `toScaleMark(aciertos, 26, rule)`, del hito 2.

### 7.4 Intentos (capa de datos)

- Nuevo `AttemptRepository` en `src/data/`, con implementación en memoria y en Dexie, el mismo test de contrato para ambas y `version(2)` con `.upgrade()` y su test de migración (reglas de `CLAUDE.md`).
- Un intento guarda:
  - el modo (`task` o `section`), el nivel, la actividad y los ids de las tareas;
  - las respuestas por ítem;
  - en listening, las escuchas por tarea;
  - las marcas de tiempo de inicio y fin y el tiempo empleado;
  - el estado (`in-progress`, `completed` o `abandoned`);
  - la puntuación por tarea y, en sección, la nota sobre 10.
- **Intento en curso:** se guarda a medida que se responde, para no perderlo al recargar (anti-objetivo de §4).
  - Hay como mucho **uno por actividad**, ya sea de práctica o de sección. Al volver, la app ofrece **continuar** o **descartar**, y al empezar otro pregunta si se descarta el anterior.
  - En sección, el cronómetro se basa en la marca de inicio, así que el tiempo sigue corriendo aunque se cierre la app, como en el examen. Si al volver se ha agotado, se muestra "Se acabó el tiempo" y la sección se entrega con lo respondido.
  - En el flujo guiado de listening, al volver se retoma en la fase que toca según el reloj. Si alguna escucha se perdió con la app cerrada, no se repite.
  - Cada intento guarda su `level` y lo conserva aunque cambie el nivel en Ajustes.
- Consultas necesarias: los últimos N intentos por actividad, el intento en curso de una actividad y los ids de tareas hechas recientemente (para evitar repeticiones).
- Se pide `navigator.storage.persist()` al guardar el primer intento, para que el navegador no borre el progreso. No bloquea si lo rechaza.

### 7.5 Selección de tareas

- **Práctica:** del tipo elegido (o de cualquiera con "Sorpréndeme"), elegir una tarea no hecha en los últimos intentos. Si ya se hicieron todas, la menos reciente.
- **Sección:** para cada tarea de la configuración (`reading-1..3`, `listening-1..3`), elegir una tarea de contenido con ese `slot`, con preferencia por las no hechas recientemente y **sin repetir `topic`** dentro de la sección. Es lógica pura y determinista cuando se le inyecta la aleatoriedad, para poder testearla.

### 7.6 Pantallas

```
Reading · B1                         Tarea (ambos modos)
┌──────────────────────────────┐     ┌──────────────────────────────┐
│ ▸ Practicar una tarea        │     │ Task 2 of 3      ⏱ 41:12    │
│   [Emparejar][Huecos][A/B/C] │     │ Instructions …               │
│   [Sorpréndeme]              │     │ ┌ texto ────────────────────┐│
│ ▸ Sección completa (60 min)  │     │ │ … [ 3 ▾ ] …              ││
│ Últimos resultados           │     │ └───────────────────────────┘│
│  Sección 6,9 · ayer          │     │ Ítems: 1 [B▾] 2 [  ▾] …      │
│  Huecos 8/10 · hoy           │     │        [Anterior] [Siguiente]│
└──────────────────────────────┘     └──────────────────────────────┘
```

- **Entrada de actividad** (`/reading`, `/listening`): selector de modo, tipos de tarea disponibles según el contenido, últimos resultados y aviso de intento en curso.
- **Pantalla de tarea:** en el móvil, texto (o reproductor) arriba y respuestas debajo; en escritorio, a dos columnas. Las respuestas son selectores nativos o botones; los huecos del texto son controles enfocables con teclado.
- **Reproductor de listening en práctica:** reproducir/pausar, avanzar y retroceder libremente, y contador de escuchas ("Escuchado 3 veces · en el examen serían 2").
- **Sección de listening, flujo guiado** (decisión de Jorge). La app hace de examinador y el usuario no controla el audio. Para cada una de las 3 tareas:
  1. **lectura de preguntas:** cuenta atrás de `readingTimeSeconds`;
  2. **1.ª escucha**, una pausa de `pauseBetweenPlaysSeconds` y la **2.ª escucha**;
  3. **repaso:** cuenta atrás de `reviewTimeSeconds`;
  4. paso automático a la tarea siguiente.

  Las respuestas de cualquier tarea ya escuchada se pueden cambiar hasta el final de la sección. No se puede pausar, avanzar ni reescuchar. El reloj global de 45 minutos se muestra, y la sección termina al acabar el repaso de la tarea 3 o al agotarse el tiempo.
- **Sección de reading:** navegación libre entre las 3 tareas (pestañas o Anterior/Siguiente) durante los 60 minutos, con entrega manual o automática al agotarse el tiempo.
- **Resultados:**
  - **tarea:** aciertos, penalizaciones y, por cada ítem, tu respuesta, la correcta y la explicación; en listening, la transcripción con el audio sin límite;
  - **sección:** aciertos sobre 26, la nota sobre 10, si supera el 5 y la revisión de cada tarea.
- Todos los textos de la interfaz pasan por i18n (en/es); el contenido de los ejercicios está solo en inglés.

### 7.7 Audio con Piper

- `scripts/generate-audio.ts` (`pnpm generate:audio`): para cada tarea de listening sin audio, o con el guion cambiado, sintetiza cada turno con su voz, añade pausas, concatena y codifica en **Opus** (bitrate bajo, voz). Escribe el audio junto al contenido y guarda en el JSON `durationSeconds` y un hash del guion, para no regenerar lo que no ha cambiado.
- **Piper y sus voces se instalan en `tools/piper/`**, que queda fuera de git, con `scripts/setup-piper` (descarga verificada por checksum). Requisitos: Windows, el PC de Jorge. Se eligen 2 o 3 voces inglesas (británica y americana) **cuya licencia permita distribuir el audio generado**, y la licencia de cada voz se anota en `docs/content/voices.md`. Codificar en Opus requiere ffmpeg, que el script de setup comprueba o instala.
- **Tiempos del flujo guiado en la configuración del examen** (para que no estén en el código). Se añaden a las tareas de listening de `content/exam-specs/*.json`:
  - `readingTimeSeconds: 120` y `reviewTimeSeconds: 60`, de la guía del candidato (docs/exam-format);
  - `pauseBetweenPlaysSeconds`, con un valor razonable y `assumption`, porque la cifra no está publicada;
  - `maxTaskMinutes: 15`, de la guía.

  `validate:content` comprueba que lectura + 2 × `durationSeconds` + pausa + repaso ≤ `maxTaskMinutes` en cada tarea de listening, y que la suma de las 3 cabe en los 45 minutos.
- **Licencia de las voces:** solo se usan voces entrenadas con datos de licencia compatible (p. ej. modelos multi-hablante sobre conjuntos CC BY 4.0, como LibriTTS-R para americano y VCTK para británico), comprobando la ficha de cada modelo. Si no hay ninguna adecuada, no se publica contenido de listening: **nunca se recurre a las voces del navegador**.
- **El CI no genera audio.** `validate:content` comprueba que cada tarea de listening tiene su archivo de audio y que el hash coincide con el guion.
- **PWA:** el audio no se precachea entero, para que la instalación no crezca con el contenido. Se cachea al escucharlo, con la estrategia CacheFirst de Workbox.

### 7.8 Ajustes compartidos y actualizaciones de la app

- **`SettingsProvider` / `useSettings()`**, cargado en el bootstrap, para que el nivel objetivo esté disponible en toda la app. La página de Ajustes pasa a usarlo.
- **Actualización de la PWA:** se cambia `registerType` de `autoUpdate` a `prompt`, con un aviso de "Hay una versión nueva · Actualizar". Así una actualización nunca recarga la app en mitad de una sección (anti-objetivo de §4).

### 7.9 Flujo del contenido del primer lote

1. Rama `content/b1-reading-listening-01`.
2. Claude Code genera las 12 tareas siguiendo `docs/exam-format/andalucia-b1.md`, con temas variados, realistas y propios del B1 (puede inspirarse en los temas de los materiales de Educación Permanente de la Junta, **sin copiar textos**).
3. Se generan los audios con `pnpm generate:audio`.
4. `pnpm validate:content`: esquema, coincidencia con la configuración, longitud de los textos dentro del máximo oficial (1800 palabras por sección de reading en B1) y audio presente.
5. **Revisión por un agente de Claude** con instrucciones de revisor de la EOI (spec §7.4): corrección del inglés, nivel B1, respuestas inequívocas y explicaciones correctas.
6. PR con revisión final de Jorge.

La **comprobación automática de nivel MCER** que pide el spec general (§7.4) entra en este hito como herramienta del CI, con una heurística basada en listas de vocabulario por nivel y legibilidad, sin dependencias de pago ni de Python en el CI. El constructor elige la heurística y sus umbrales, la documenta y la calibra con el propio lote.

## 8. Restricciones

- Todas las de `CLAUDE.md` (dominio puro, la UI sin Dexie, i18n, 360 px sin scroll horizontal, coste cero).
- Ningún texto ni audio de exámenes oficiales en el repo.
- Audio solo generado con voces de licencia compatible; la licencia, documentada.
- La migración de Dexie `version(1)` → `version(2)` no puede perder los ajustes existentes (test de migración).

## 9. Qué queda a criterio del constructor

- La heurística concreta de nivel MCER y sus umbrales.
- Las voces concretas de Piper (con la restricción de licencia), el bitrate de Opus y la duración de las pausas.
- El diseño visual de las pantallas, dentro del esbozo de §7.6 y de las restricciones de accesibilidad.
- La forma exacta de los esquemas Zod del contenido, siempre que cubran los campos de §7.1 y las comprobaciones de §7.2 y §7.9.
- El número N de intentos recientes que cuentan para evitar repeticiones.
