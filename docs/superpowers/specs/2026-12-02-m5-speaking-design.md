# Hito 5 — Speaking y mediación oral: documento de diseño

- **Fecha:** 2026-12-02
- **Estado:** borrador para aprobación
- **Spec general:** `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§5, §6.4, hito 5 de §9)
- **Formato oficial:** `docs/exam-format/andalucia-b1.md` y `andalucia-b2.md` (PROCOTO + MEDTO), `README.md` §6 (rúbricas y bandas oficiales 10, 8, 6.5, 4, 1) y `content/exam-specs/*.json`
- **Hito anterior:** `docs/superpowers/specs/2026-12-02-m4-writing-mediation-design.md` (corrección externa, paquete, bloque `MRTIACHER-MARKS`, rúbrica)

## 1. Intención

Que Jorge practique la **parte oral de la PEC** (monólogo, diálogo con un compañero y mediación oral) en condiciones parecidas al examen y reciba una nota con la rúbrica oficial, sin coste. Lo que más le interesa es **conversar**: la conversación real ocurre en **claude.ai en modo voz** (incluido en su plan), con un "pase de examinador" que prepara la app. La app se encarga de lo que claude.ai no hace: las tarjetas, los tiempos de preparación y de exposición, **grabarle para que se escuche**, una transcripción opcional con métricas y el registro de las notas.

Cambia respecto al spec general (§6.4): **no se construye el compañero guionizado dentro de la app**. Jorge lo descartó porque una conversación por palabras clave es rígida y cara de escribir, y claude.ai en voz da conversación real gratis.

## 2. Objetivos

1. **Práctica en solitario en la app** del **monólogo** y de la **mediación oral**:
   - tarjeta de la tarea (monólogo: tema y tres preguntas; mediación: infografía en inglés y destinatario/situación del mensaje de voz);
   - **preparación** con reloj y un área de notas que sigue visible al hablar (en el examen no se pueden leer las notas de forma lineal: la app lo recuerda);
   - **exposición** con cuenta atrás (monólogo 5–5,5 min; mediación 2–2,5 min, de `exam-specs`) y **grabación** del micrófono;
   - al terminar: escuchar la grabación, ver la transcripción y las métricas si están activadas.
2. **Pase de examinador para claude.ai (modo voz)**, un botón "Copy examiner pass" por tarea y uno para la sección completa:
   - **monólogo y mediación:** Claude hace de examinador: da las instrucciones, controla el tiempo, no ayuda;
   - **diálogo:** Claude hace de **compañero de examen** (candidato B, nivel del examen, turnos cortos, negocia, opina y llega a un acuerdo) y da las instrucciones iniciales y de cierre como examinador;
   - al final, Claude escribe su evaluación **en texto** (en inglés) con un bloque `MRTIACHER-MARKS` por tarea, que Jorge pega en la app como en writing.
3. **Paquete de transcripción** (práctica en solitario con transcripción activada): como el paquete de writing, con la tarjeta, la transcripción y la rúbrica oral, para corregir por texto en claude.ai. Sin transcripción, la app ofrece el pase de voz.
4. **"Control fonológico" autoevaluado:** Claude no oye la pronunciación (en modo voz recibe texto). La app reproduce la grabación junto a una guía breve de las bandas oficiales de ese criterio y Jorge elige la banda. Claude puede proponer una **estimación** (línea `phonological-control` en su bloque) que aparece como sugerencia y que Jorge acepta o cambia. Se guarda marcado como autoevaluado.
5. **Transcripción y métricas opcionales** con el reconocimiento de voz del navegador:
   - **desactivado por defecto**; se activa en Ajustes con un aviso claro: el audio va a los servidores de Google o Apple, necesita conexión y no funciona en todos los navegadores (Firefox no; Safari/iOS con limitaciones);
   - métricas: palabras por minuto, pausas largas (silencios ≥ 3 s detectados en el audio de la grabación, sin depender del reconocimiento), conectores del nivel usados frente a una lista de referencia;
   - si el navegador no lo soporta o falla, la práctica sigue sin transcripción y lo dice.
6. **Grabaciones guardadas solo en el dispositivo** (IndexedDB), las **20 más recientes**; se pueden escuchar al autoevaluarse aunque la nota de claude.ai llegue más tarde, y borrar.
7. **Notas como en la EOI:**
   - monólogo y diálogo: 5 criterios × 10 = /50 por tarea; se cuenta **×2** (como los dos examinadores que suman) → /100 por tarea; speaking /200 → nota sobre 10 con `toScaleMark` y la regla de apto;
   - mediación oral: 2 criterios × 10 = /20;
   - **actividad de mediación:** oral /20 + escrita /20 = /40. La pantalla de resultados de speaking muestra la mediación oral y, si existe una mediación escrita corregida, la nota combinada orientativa con la escrita más reciente. La combinación formal en un simulacro llega en M7.
8. **Sección completa (simulacro de la parte oral):** las tres tarjetas a la vez con **20 min de preparación compartida** (notas), y un pase de examinador que cubre las tres tareas en una conversación de voz. Grabar durante la sección es opcional (en el mismo móvil puede chocar con el micrófono de claude.ai; la app lo avisa).
9. **Rúbrica oral B1** con descriptores propios para las bandas ancla oficiales (10, 8, 6.5, 4, 1, 0) de los criterios orales y de la mediación oral, parafraseando las hojas de observación oficiales (revisión del examinador contra los PDF, como en M4).
10. **Primer lote B1:** 2 tarjetas de monólogo, 2 de diálogo y 2 de mediación oral, temas distintos de los ya usados, revisadas por el agente examinador.

## 3. No-objetivos

- Compañero guionizado o reconocimiento de intención dentro de la app (descartado por Jorge).
- Evaluar la pronunciación automáticamente o enviar audio a claude.ai (no lo acepta).
- Síntesis de voz en la app (`speechSynthesis`): no hace falta sin compañero guionizado.
- Panel de progreso y simulacro completo de las cinco actividades (M7).
- Contenido B2 (M8); el código soporta B2 desde los datos de `exam-specs`.

## 4. Anti-objetivos

- **Perder una grabación** sin avisar (cuota llena, fallo al guardar, recarga a mitad): si no se puede guardar, se dice y se ofrece descargarla.
- **Grabar o enviar audio sin que Jorge lo sepa:** el micrófono solo se abre al pulsar "Start speaking", con indicador visible; el reconocimiento de voz (que envía audio fuera) está apagado por defecto.
- **Notas inventadas:** el control fonológico nunca se rellena solo; la estimación de Claude es una sugerencia que hay que confirmar. Como en writing, nada se guarda sin confirmar y los bloques mal formados se muestran como error.
- Copiar tarjetas o descriptores oficiales.

## 5. Restricciones

- Las de `CLAUDE.md` (TS strict, UI sin Dexie, dominio puro, i18n en/es, móvil primero a 360 px, contenido validado con Zod, ids `<level>-<activity>-<type>-NNNN`).
- Dexie: nueva `version(3)` con la tabla de grabaciones y su prueba de migración (las versiones 1 y 2 no se tocan).
- APIs del navegador (`MediaRecorder`, `getUserMedia`, `SpeechRecognition`, Web Audio) detrás de interfaces en `src/speech/`, con dobles para los tests; nada de esto en `src/domain/`.
- Coste cero; claude.ai por copiar/pegar.

## 6. Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| **A. Pantallas propias de speaking + piezas de corrección compartidas + grabaciones guardadas (elegido)** | Se mueven a `src/features/grading/` las piezas de corrección de writing (copiar, pegar, notas a mano, resultados genéricos) y speaking tiene sus pantallas; grabaciones en Dexie | Reutiliza sin reescribir writing; la autoevaluación funciona días después | Refactor moderado de writing y una tabla nueva |
| B. Como A sin guardar grabaciones | Grabación solo en la sesión, con descarga | Más simple | La autoevaluación tendría que ser inmediata, antes de tener la nota de claude.ai |
| C. Marco genérico de "actividad corregida fuera" | Mismas páginas para writing y speaking | Menos código a la larga | Refactor grande de writing ya probado; más riesgo |

Jorge eligió **A**. Antes eligió: **sin compañero guionizado** (conversación en claude.ai), y **control fonológico autoevaluado con estimación opcional de Claude**.

## 7. Diseño

### 7.1 Contenido

- `content/<level>/speaking/`:
  - **`oral-monologue`** (`speaking-1`): `title`, `topic`, `instructions`, `questions` (exactamente 3), `source`.
  - **`oral-dialogue`** (`speaking-2`): `title`, `topic`, `instructions`, `situation`, `roles` (`candidateA`: lo que hace Jorge; `candidateB`: lo que hace Claude, con su postura y lo que debe negociar), `goals` (lo que la pareja debe acordar o decidir), `source`.
- `content/<level>/mediation/`:
  - **`oral-mediation`** (`mediation-oral`): `title`, `topic`, `instructions`, `recipient` y `situation` del mensaje de voz, `infographic` (mismo formato que en writing), `mediationFocus` (breve, para el candidato) y `mediationKey` (solo para el examinador), `source`.
- Ids: `b1-speaking-oral-monologue-0001`, `b1-speaking-oral-dialogue-0001`, `b1-mediation-oral-mediation-0001`.
- El validador aplica esquema, hueco, ids únicos, nivel CEFR a los textos que ve el candidato y la rúbrica.
- **Tiempo de preparación en práctica** (*decisión del controlador*, supuesto documentado en `exam-specs` con `assumption`): el examen da 20 min para las tres tareas; en práctica de una tarea se proponen **8 min para el monólogo, 7 para el diálogo y 5 para la mediación** (suman 20), con opción de saltar la preparación.
- **Conectores de referencia** por nivel en `content/connectors/<level>.json` (lista propia de conectores B1, fuera de `content/<level>/` para que el catálogo no la lea como tarea), validada.

### 7.2 Rúbrica

`content/rubrics/<level>.json` pasa a tener dos bloques: `written` (lo que hay hoy) y `oral`, **organizado por tipo de tarea** (*decisión del controlador*, porque las hojas oficiales describen distinto un mismo criterio en el monólogo y en el diálogo): `oral['oral-monologue']`, `oral['oral-dialogue']` y `oral['oral-mediation']`, cada uno con sus criterios de `exam-specs` (`task-fulfilment`, `organisation`/`interaction`, `phonological-control`, `range`, `accuracy`; mediación: `mediation-task`, `mediation-strategies`). Mismas anclas oficiales. Se migra `b1.json` y se actualizan `getRubric`, el validador y el paquete de writing (que lee `written`).

### 7.3 Datos

- `AttemptActivity` añade `'speaking'`. *Decisión del controlador:* toda la práctica oral, incluida la mediación oral, son intentos `speaking`; una sección es **un solo intento** con tres tareas (monólogo, diálogo, mediación oral). La nota de mediación se calcula buscando las tareas de tipo `oral-mediation` (en intentos `speaking`) y `written-coproduction-mediation` (en intentos `writing`). `TaskAttempt` añade `recordingId?: string`, `transcript?: string` y `metrics?: SpeakingMetrics`.
- `ExternalGrading` añade `selfAssessed?: CriterionId[]` (criterios puestos por Jorge, hoy solo `phonological-control`) y `suggested?: Partial<Record<CriterionId, Band>>` (la estimación de Claude, guardada aparte de la nota).
- **Grabaciones:** repositorio nuevo `RecordingRepository` (interfaz en `src/data/`, memoria y Dexie, contrato compartido): `save(rec)`, `get(id)`, `delete(id)`, `listRecent(limit)`; `Recording { id, attemptId, createdAt, mimeType, durationMs, data: ArrayBuffer }` (ArrayBuffer en lugar de Blob por compatibilidad de IndexedDB en Safari y en los tests). Dexie `version(3)` añade `recordings: '&id, attemptId, createdAt'`; al guardar, se borran las más antiguas por encima de 20 (en la misma transacción), **excepto** las de tareas cuyo control fonológico sigue pendiente (*decisión del controlador*: el límite es blando; `save` recibe los ids protegidos). Prueba de migración desde la versión 2.
- **Sección:** una sola grabación para toda la conversación, enlazada a las tres tareas (mismo `recordingId`).

### 7.4 Voz (`src/speech/`)

- `Recorder` (interfaz) sobre `MediaRecorder` + `getUserMedia`: `start()`, `stop() → Blob`, nivel de audio para el indicador y para detectar silencios; elige el `mimeType` soportado (webm/opus en Chrome, mp4/aac en Safari).
- `Transcriber` (interfaz) sobre `SpeechRecognition`/`webkitSpeechRecognition` en `en-GB`, continuo, con resultados finales; `isSupported()`.
- `computeSpeakingMetrics(transcript, durationMs, silences, connectors)` en `src/domain/` (puro): palabras por minuto, pausas ≥ 3 s, conectores usados/no usados.
- El ajuste "Transcripción" vive en `settings` (desactivado por defecto) con su texto de aviso en Ajustes.
- *Decisión del controlador:* se intenta grabar y transcribir a la vez; si el navegador no deja (habitual en Android/iOS: el reconocimiento toma el micrófono), **gana la grabación** y la transcripción se marca como no disponible en esa práctica, con un aviso. La grabación es la que sirve para autoevaluarse.

### 7.5 Pase de examinador y paquete (`src/prompts/`)

- `buildSpeakingPass({ level, tasks, rubric, mode: 'voice' })`: rol (examinador; en el diálogo, compañero B + examinador), tarjetas, tiempos de cada tarea, cómo comportarse (no ayudar, turnos cortos en el diálogo, nivel del examen, no corregir durante la prueba), y al final: "write your evaluation in text" con el feedback en inglés y un bloque por tarea con sus criterios. Para los criterios con `phonological-control` se pide como estimación y se explica que el candidato la confirmará escuchando su grabación.
- `buildSpeakingPackage({ … mode: 'transcript' })`: igual que el paquete de writing pero con la transcripción y un aviso de que procede de reconocimiento automático (errores de reconocimiento no se cuentan como errores del candidato).
- Se reutiliza `parseMarksBlocks`. Al leer, `phonological-control` va a `suggested`, no a `marks`.

### 7.6 Pantallas

- **Speaking (inicio):** práctica (monólogo / diálogo / mediación oral / "Surprise me"), sección completa, últimos intentos con estado y enlace, aviso si el navegador no puede grabar.
- **Práctica de monólogo o mediación:** tarjeta → preparación (reloj + notas) → "Start speaking" (permiso del micrófono, indicador de grabación, cuenta atrás) → fin: reproducir, transcripción/métricas, "Copy package" (si hay transcripción) o "Copy examiner pass (voice)".
- **Práctica de diálogo:** tarjeta con la situación y el papel de Jorge → preparación → "Copy examiner pass (voice)" para hacerlo en claude.ai; grabación opcional.
- **Sección:** tres tarjetas, 20 min de preparación compartida, pase de las tres tareas. Durante la conversación en claude.ai la app muestra un **reloj orientativo por tarea** (monólogo → diálogo → mediación, con sus tiempos y un botón "Next task"), sin entrega automática; después espera la respuesta pegada.
- **Mediación (`/mediation`, hoy marcador de "próximamente"):** *decisión del controlador:* pasa a ser una página sencilla que enlaza a la práctica escrita (coproducción en Writing) y oral (en Speaking) y muestra la última nota combinada orientativa (oral /20 + escrita /20).
- **Corrección y resultados:** las piezas compartidas de writing (`src/features/grading/`), más el **paso de autoevaluación** del control fonológico: reproductor de la grabación de la tarea, guía de bandas, sugerencia de Claude si la hay; sin banda elegida la tarea queda pendiente. **Si no hay grabación** (diálogo o sección sin grabar), la autoevaluación se hace igual, de memoria o aceptando la estimación de Claude (*decisión del controlador*), para que ninguna tarea quede pendiente para siempre. Resultados: /50 y /100 por tarea, speaking /200 y nota, mediación oral /20 y la combinada orientativa.

## 8. Lo que queda al constructor

- La división exacta del refactor de writing a `features/grading/` (sin cambiar su comportamiento; sus tests siguen pasando).
- El umbral de silencio y el método de detección (nivel RMS del audio), dentro de ≥ 3 s.
- La lista concreta de conectores B1 (propia).
- Texto de los descriptores orales (propio, revisado por el examinador contra los PDF oficiales).

## 9. Riesgos y foco de revisión

- **Permisos y soporte:** micrófono denegado, navegador sin `MediaRecorder` o sin reconocimiento; iOS Safari (formatos, gesto del usuario).
- **Cuota de almacenamiento:** grabaciones grandes; fallo al guardar → aviso y descarga.
- **Writing no se rompe** con el refactor de corrección ni con el cambio de la rúbrica a `written`/`oral`.
- **Bloques de Claude tras una conversación de voz:** el texto final puede llegar con formato distinto; `phonological-control` nunca entra en `marks` sin confirmación.
- **360 px** en la tarjeta de mediación (infografía) y en la pantalla de autoevaluación.
