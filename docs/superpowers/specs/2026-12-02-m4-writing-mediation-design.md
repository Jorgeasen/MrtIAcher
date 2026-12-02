# Hito 4 — Writing y mediación escrita: documento de diseño

- **Fecha:** 2026-12-02
- **Estado:** borrador para aprobación
- **Spec general:** `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§5, §6.3, §7, hito 4 de §9)
- **Formato oficial:** `docs/exam-format/` (README §6 rúbricas, `andalucia-b1.md`, `andalucia-b2.md`) y `content/exam-specs/*.json`
- **Hito anterior:** `docs/superpowers/specs/2026-12-01-m3-reading-listening-design.md` (modos práctica/sección, intentos, reloj de sección)

## 1. Intención

Que Jorge pueda **practicar las dos tareas escritas de la PEC** (producción y coproducción con mediación integrada) en las condiciones del examen, y obtener una **corrección con la rúbrica oficial** sin pagar API: la app prepara un paquete que él pega en claude.ai, y la nota vuelve a la app para quedar en su historial y alimentar el progreso por criterio.

Es también la base de todo lo que "se corrige fuera de la app": el speaking y la mediación oral (M5–M6) y los simulacros (M7) reutilizarán el mismo modelo de corrección externa, el generador de paquetes y el lector de notas.

## 2. Objetivos

1. **Dos modos**, como en M3, al entrar en Writing:
   - **Practicar una tarea:** elegir producción, coproducción o "Sorpréndeme". Sin reloj obligatorio (reloj opcional con el tiempo orientativo).
   - **Sección completa:** las dos tareas seguidas en el orden de `exam-specs`, con el tiempo oficial (B1 60 min, B2 75 min) y entrega automática al agotarse.
2. **Escribir en la app por defecto:** área de texto con **contador de palabras en vivo** frente al intervalo de la tarea (aviso por debajo del mínimo y por encima del máximo, sin bloquear), **corrector del navegador desactivado** (`spellcheck=false`, `autocorrect`/`autocapitalize` apagados) y **autoguardado** mientras se escribe.
3. **Modo papel opcional:** al empezar, "Lo escribo a mano". La app muestra la tarea y el reloj, no pide texto, y el paquete indica adjuntar una foto del texto manuscrito.
4. **Paquete de corrección** (botón "Copiar paquete"): instrucciones a Claude, la tarea completa (incluidos el mensaje de entrada y la infografía), el texto de Jorge (o el aviso de foto), la rúbrica con descriptores por banda y el formato obligatorio del bloque de notas. En inglés.
5. **Vuelta de la nota:**
   - **A (principal):** Jorge pega la respuesta completa de Claude; la app extrae el bloque `MRTIACHER-MARKS`, valida cada nota contra la escala de bandas, calcula los puntos y la nota, y guarda el comentario.
   - **B (alternativa siempre disponible):** introducir a mano la banda de cada criterio, con el comentario opcional. También sirve para corregir lo que la app leyó mal.
   - La corrección es **opcional y diferible**: un intento entregado sin nota queda "pendiente de corregir" y se puede corregir más tarde desde los últimos intentos.
6. **Puntuación como en la EOI:**
   - cada criterio, una banda de `rubricBands` (10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0);
   - producción y coproducción: 4 criterios → /40 cada una; writing /80 → nota sobre 10 con `toScaleMark` y la regla de apto de `passRule`;
   - mediación escrita: 2 criterios → /20, calificada sobre el mismo texto de la coproducción.
7. **Resultados:** por tarea, puntos por criterio, /40 (y /20 de mediación en la coproducción), nota de la sección y si supera el mínimo; el comentario de Claude se puede releer.
8. **Criterios con identificadores estables** (deuda anotada en M3): `task-fulfilment`, `organisation`, `range`, `accuracy`, `mediation-task`, `mediation-strategies` ahora, y `interaction`, `phonological-control` reservados para el speaking. Los nombres visibles van en i18n (en, y en es con el nombre oficial: "Cumplimiento de la tarea", etc.). `exam-specs` pasa a usar los identificadores.
9. **Primer lote de contenido B1:** 2 tareas de producción y 2 de coproducción con mediación, temas distintos entre sí y respecto a los de M3. Las revisa el **agente examinador EOI**, el mismo procedimiento que en M3 (spec general §8, paso 5). Es un subagente con instrucciones de revisor de exámenes de la EOI que clasifica cada hallazgo como Must fix, Should fix o Minor. Antes de abrir la PR se resuelven todos los Must fix y Should fix, y un segundo pase confirma que están resueltos. Revisa también los descriptores de banda.
10. **Deuda prioritaria de M3**, una tarea propia del plan (su issue y su PR), antes del contenido. *Decisión del controlador:*
    - **Versión del audio:** `audioUrl` añade `?v=<primeros 8 caracteres del scriptHash>`; la caché del service worker trata cada versión como un archivo distinto. Así, tras editar un guion no se sirve el audio viejo.
    - **Resincronizar la escucha guiada:** si el audio se pausa solo durante una fase de escucha (llamada, notificación, cambio de pestaña en iOS), al volver se reanuda en la posición que marca el reloj o, si el navegador lo bloquea, aparece "Resume". El botón "Resume" bloqueado lleva una pista visible, por ejemplo "Tap to continue the recording", en i18n.
    - **Chunk > 500 kB:** se investiga su origen (probablemente el catálogo de contenido empaquetado) y se divide con carga diferida por nivel o actividad. Si no basta, se documenta y se ajusta el límite del aviso.
    - **e2e:** comprobación a 360 px de los demás tipos de tarea (gapped-text, multiple-choice, sentence-completion y la cabecera de listening); tras pulsar Play, aserción sobre algo que cambia; coherencia entre N/26 y la nota; marca "Incorrect" en la revisión de práctica.

## 3. No-objetivos

- Corregir en la app (sin IA en tiempo de ejecución, spec §5) ni llamar a claude.ai desde la app.
- Leer la foto del modo papel en la app (lo hace claude.ai).
- Nota de la **actividad de mediación**: necesita la mediación oral (M6). Hasta entonces la mediación escrita guarda su /20 y la actividad "mediación" se muestra como pendiente.
- Panel de progreso global y simulacros (M7); aquí solo se guardan las notas por criterio y se muestran los últimos intentos.
- Contenido B2 (M8). El código soporta B1 y B2 desde ya (intervalos de palabras y tiempos salen de `exam-specs`).
- Editor enriquecido, corrector propio o sugerencias mientras se escribe.

## 4. Anti-objetivos (sería un fracaso aunque funcione)

- Perder el texto de Jorge (cierre de la pestaña, recarga, fin del tiempo, fallo al guardar).
- Notas inventadas o mal leídas sin que Jorge lo vea: si el bloque falta, está incompleto o trae una banda que no existe, la app **no guarda nada en silencio**; lo dice y ofrece la entrada manual.
- Copiar descriptores o tareas de los materiales de la Junta: los descriptores de banda se escriben con palabras propias a partir de las hojas oficiales; las tareas son originales.
- Que el contador de palabras o el reloj distraigan más que ayuden en el móvil (360 px sin scroll horizontal; el área de texto ocupa el espacio útil).

## 5. Restricciones

- Las de `CLAUDE.md`: TS strict, sin `any`, UI sin Dexie, `src/domain/` puro, todo texto visible en i18n (en + es), HashRouter, móvil primero, contenido solo en `content/` validado con Zod, ids `<level>-<activity>-<type>-NNNN`.
- Cambios en Dexie: nueva `version(3)` (nunca editar la 2) con `.upgrade()` si hace falta y prueba de migración. Los intentos de reading/listening existentes deben seguir leyéndose igual.
- Coste cero; claude.ai mediante copiar/pegar.
- Explicaciones y feedback en inglés.

## 6. Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| A. Ampliar intentos solo para writing | Texto, modo papel y notas dentro del intento de cada tarea | Rápido; reutiliza reloj y guardado | Hecho a medida; el speaking obligaría a rehacerlo |
| B. Almacén aparte de "textos escritos" | Repositorio nuevo, separado de los intentos | Separación limpia | Duplica sección/reloj; el progreso leería de dos sitios |
| **C. Corrección externa genérica en los intentos (elegido)** | Los intentos ganan una parte de corrección externa común a cualquier tarea que se corrige fuera; paquete y lector en `src/prompts/` | Speaking, mediación oral y simulacros la reutilizan sin cambios | Algo más de diseño ahora y una migración de Dexie |

Jorge eligió **C**. También eligió: escribir en la app por defecto con modo papel opcional, y la vuelta de notas por bloque legible con entrada manual como alternativa.

## 7. Diseño

### 7.1 Contenido

Carpeta `content/<level>/writing/`. Dos tipos de tarea, con el mismo `type` que su hueco en `exam-specs`:

- **`written-production`** (writing-1): `title`, `instructions` (consigna en estilo oficial), `points` (las tres pautas), `topic`, `source`. Los límites de palabras salen del hueco de `exam-specs` (`wordsMin`/`wordsMax`); no se repiten en el contenido.
- **`written-coproduction-mediation`** (writing-2): lo anterior más
  - `input`: el mensaje al que se responde (`kind: 'email' | 'chat'`, remitente, asunto opcional, cuerpo);
  - `infographic`: tarjeta de datos estructurados (título, fuente ficticia, secciones con cifras y frases cortas) que se pinta como componente, no como imagen;
  - `mediationFocus`: qué información de la infografía debe transmitirse y para quién ; se muestra al candidato, así que es una pauta breve y genérica (qué tipo de información y para quién) que no da la selección hecha;
  - `mediationKey` (opcional, solo para el corrector): la selección esperada de la fuente, lo que no hace falta y las alternativas aceptables. Va en el paquete como "Mediation key (for the marker only)" y la pantalla del candidato no lo muestra.

Ids: `b1-writing-written-production-0001`, `b1-writing-written-coproduction-mediation-0001` (convención actual; el `type` del id es el del hueco).

El validador aplica a estas tareas: esquema, coincidencia con el hueco, ids únicos y el `checkCefrLevel` sobre `instructions`, `points`, `input.body` y los textos de la infografía.

### 7.2 Modelo de datos: corrección externa

`Attempt` admite las actividades `writing` (y más adelante `speaking`, `mediation`). Cada `TaskAttempt` de writing añade:

- `text?: string` y `medium: 'typed' | 'paper'`;
- `grading?: ExternalGrading`.

`ExternalGrading` (genérico, en `src/domain/`):

- `status: 'pending' | 'graded'`;
- `marks: Partial<Record<CriterionId, Band>>`;
- `feedback?: string` (texto pegado, recortado a un máximo razonable);
- `source: 'parsed' | 'manual'`;
- `gradedAt?: number`.

La puntuación de una tarea sale de las bandas: suma de los criterios de su rúbrica (`/40`) y, en la coproducción, de los de mediación (`/20`). La de la sección: `toScaleMark(suma, 80, passRule)`. Mientras falte la nota de alguna tarea, la sección es "pendiente".

Dexie `version(3)`: añade lo necesario para listar intentos de writing (índices existentes `[activity+status]` sirven; si no hace falta cambiar índices, la versión 3 solo documenta el nuevo `activity` y su prueba de migración comprueba que los intentos de la versión 2 se leen igual). `sanitizeAttempt` acepta los nuevos campos y rechaza bandas fuera de la escala.

### 7.3 Escritura y modos

- Reutiliza `useSectionAttempt`/`useSectionClock` y el patrón práctica/sección de M3.
- **Autoguardado** con rebote (~1 s) y al salir de la página (`visibilitychange`/`pagehide`); el texto sobrevive a recargas y al fin del tiempo.
- **Contador de palabras** (`countWords` en `src/domain/`): fragmentos separados por espacios que contienen al menos una letra o cifra; contracciones y palabras con guion cuentan como una. Es una convención propia (el método oficial no está publicado) y se muestra como orientación.
- **Fin del tiempo en sección:** se entrega lo escrito; el texto nunca se descarta.
- **Modo papel:** se elige por tarea al empezar; sin área de texto; el reloj y la tarea igual.

### 7.4 Paquete de corrección (`src/prompts/`)

**Un paquete por intento** (decisión de Jorge): en práctica cubre una tarea; en sección cubre **las dos tareas de la sección en un solo paquete**, para copiar y pegar una sola vez. Claude devuelve un bloque de notas por tarea.

`buildWritingPackage(attempt, tasks, spec, rubric)` devuelve texto plano en inglés:

1. Rol: examinador de la PEC de la EOI de Andalucía, nivel B1/B2, un solo corrector.
2. La tarea completa (consigna, pautas, mensaje de entrada, infografía en texto, intervalo de palabras).
3. El texto de Jorge con su recuento de palabras, o "the candidate's handwritten text is in the attached photo".
4. La rúbrica: cada criterio con su escala `10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0` y descriptores escritos con palabras propias. Los archivos de rúbrica van en `content/rubrics/<level>.json` y se validan con Zod. *Decisión del controlador:*
   - **Bandas descritas:** las bandas ancla oficiales **10, 8, 6.5, 4 y 1**, más un descriptor para **0** (un único juicio sobre el texto entero: no alcanza ni la banda 1 o no responde a la tarea). El paquete indica a Claude que use las bandas intermedias (9 entre 10 y 8, 7 entre 8 y 6.5, 5 entre 6.5 y 4, 2.5 entre 4 y 1) cuando el texto quede entre dos anclas. Fuente: las hojas de observación 2025/26 (producción y coproducción escrita B1, mediación escrita B1/B2) y la tabla de mediación escrita de 2023 [S7] solo llevan descriptor en esas columnas (revisión del examinador, M4 Task 7; `docs/exam-format/README.md`, apdo. 6). El esquema exige que estén las seis claves.
   - **Fuente:** el constructor consulta las hojas de observación y las tablas de mediación enlazadas como [S7] en `docs/exam-format/README.md`, y las parafrasea sin copiarlas.
   - **Nivel:** en M4 solo se escribe la rúbrica **B1**. La de B2 llega con el contenido B2 (M8). Si se pide un paquete de un nivel sin rúbrica, es un error de contenido que detecta `validate:content`, no la pantalla.
5. Qué devolver: comentario en inglés (puntos fuertes, errores con su corrección, cómo subir de banda) y, **al final**, el bloque:

```
MRTIACHER-MARKS
task: b1-writing-written-coproduction-mediation-0001
task-fulfilment: 7
organisation: 6.5
range: 5
accuracy: 6.5
mediation-task: 7
mediation-strategies: 5
END-MARKS
```

### 7.5 Lector de notas

`parseMarksBlocks(text, expected)` en `src/prompts/` (puro), donde `expected` lista, por tarea del intento, su id y sus criterios:

- busca todos los bloques `MRTIACHER-MARKS … END-MARKS` (tolera markdown, bloques de código, espacios, mayúsculas, coma decimal `6,5`); si una tarea aparece en varios bloques, vale el último;
- para cada tarea esperada comprueba que hay bloque, que están todos sus criterios y que cada valor es una banda válida; un bloque con un `task` que no pertenece al intento es un error;
- el resultado es **por tarea**: las tareas con bloque correcto se pueden guardar; las que fallan se muestran con sus errores legibles y pasan a la entrada manual con lo que sí se leyó ya rellenado. Nada se guarda sin que Jorge confirme;
- el texto pegado se guarda como `feedback` en cada tarea del intento (el mismo comentario para las dos en sección).

### 7.6 Pantallas

- **Writing (inicio):** modos, nivel actual, últimos intentos con su estado (pendiente / nota) y acceso a corregir los pendientes.
- **Tarea:** consigna y pautas; en la coproducción, pestañas o bloques plegables "Message" e "Infographic" para que en 360 px el texto quede visible; área de texto; contador; reloj.
- **Entregado:** botón "Copy package" (con confirmación "copiado" y alternativa de seleccionar el texto si el portapapeles falla), "Paste Claude's answer" (área grande) y "Enter marks manually".
- **Resultados:** puntos por criterio, /40, /20 de mediación, nota de la sección y apto; comentario plegable.

## 8. Lo que queda al constructor

- El reparto exacto en componentes y hooks, siguiendo los patrones de `features/section` y `features/practice`.
- El texto de los descriptores de banda (propio, revisado por el agente examinador).
- La forma visual de la tarjeta de infografía, dentro de Tailwind y móvil primero.
- Si la versión 3 de Dexie necesita índices nuevos o solo la prueba de migración.

## 9. Riesgos y foco de revisión

- **Pérdida de texto** al recargar, al expirar el reloj o si falla el guardado: probar todos.
- **Lectura de los bloques**: respuestas de Claude con el bloque dentro de un bloque de código, con texto después, con un bloque repetido para la misma tarea (vale el último), con un bloque que falta en una sección de dos tareas, con un `task` ajeno, con coma decimal o con una banda inexistente (`6`, `7.5`).
- **Intentos de M3**: siguen leyéndose tras la migración.
- **Portapapeles** en iOS/Safari: `navigator.clipboard.writeText` puede fallar; debe haber alternativa.
- **360 px** con la coproducción (mensaje + infografía + texto).
