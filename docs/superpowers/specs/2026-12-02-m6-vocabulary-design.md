# Hito 6 — Vocabulario con repaso espaciado: documento de diseño

- **Fecha:** 2026-12-02
- **Estado:** borrador para aprobación
- **Spec general:** `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§6.5, hito 6 de §9)

## 1. Intención

Que Jorge amplíe el vocabulario de B1/B2 que necesita para el examen con **repaso espaciado**: la app le pregunta cada palabra cuando está a punto de olvidarla. Cubre comprensión (reading, listening) y expresión (writing, speaking): cada palabra se aprende primero reconociéndola y después produciéndola. Las palabras le llegan de dos sitios: mazos por nivel y tema preparados en el repositorio, y las palabras que encuentra en los ejercicios.

## 2. Objetivos

1. **Mazos por nivel y tema**: primer lote **B1** de unos **8 temas × 25 palabras** (≈200). Cada palabra: forma, categoría (noun, verb, adjective, adverb, phrase…), **definición en inglés**, **traducción al español**, **frase de ejemplo** y la forma que va en el hueco de esa frase (para producir). Revisados por el agente examinador.
2. **Dos tipos de tarjeta por palabra** (decisión de Jorge, C):
   - **Reconocer:** palabra + ejemplo → "Mostrar significado" → definición en inglés y traducción → el usuario se puntúa: Otra vez / Difícil / Bien / Fácil.
   - **Producir:** se desbloquea cuando la tarjeta de reconocer de esa palabra lleva **una semana estable** (estabilidad FSRS ≥ 7 días). Muestra solo la **definición en inglés** y la frase con hueco; el usuario **escribe la palabra**; la app comprueba: acierto → elige Bien o Fácil; fallo → Otra vez, salvo "Ha sido una errata" → Difícil. Siempre muestra la respuesta correcta.
3. **Repaso espaciado con FSRS** (`ts-fsrs`, MIT; Jorge aprobó instalarlo). Cada tarjeta (palabra × tipo) tiene su propio calendario.
4. **Sesión diaria "Repasar hoy"**: primero las tarjetas vencidas, después hasta **N tarjetas nuevas al día** (**10** por defecto, ajustable en Ajustes). El usuario elige qué temas está aprendiendo. *Decisiones del controlador:*
   - las palabras que el usuario añade desde un ejercicio (de mazo o propias) entran **ya**, sin contar en el límite y aunque su tema no esté activo: las ha elegido él;
   - las tarjetas de producir que se desbloquean entran como nuevas **dentro** del límite diario y van antes que las palabras nuevas de los mazos, para que no se acumulen de golpe.
5. **Añadir desde los ejercicios** (decisión de Jorge, A): tras corregir un reading o un listening, tocar una palabra del texto o de la transcripción:
   - si está en algún mazo del nivel → se añade a sus repasos (como palabra nueva prioritaria);
   - si no → **tarjeta propia** con la palabra y la frase donde apareció; Jorge escribe la traducción (obligatoria) y la definición en inglés (opcional). Se puede editar después.
6. **Contadores**: cuántas tarjetas tocan hoy, en la portada y en Vocabulario.
7. **Historial de repasos** guardado (cada respuesta con fecha y puntuación) para las estadísticas del hito 7.

## 3. No-objetivos

- Estadísticas, racha y panel de progreso (hito 7), exportar/importar (hito 7).
- Mazos B2 (hito 8).
- Audio de pronunciación de las palabras.
- Añadir desde writing o speaking (los textos son del usuario).
- Ajustar los parámetros de FSRS por usuario (se usan los de por defecto de `ts-fsrs`).

## 4. Anti-objetivos

- Perder el progreso de repaso (fallo al guardar sin aviso, migración que borra datos).
- Que una errata tonta cuente como olvido sin poder corregirlo.
- Que la sesión diaria se haga eterna: el número de nuevas está limitado y las vencidas se ordenan por prioridad (más atrasadas primero).
- Copiar definiciones de diccionarios con derechos: las definiciones son propias.

## 5. Restricciones

- Las de `CLAUDE.md` (TS strict, UI sin Dexie, dominio puro, i18n en/es, 360 px, contenido validado con Zod).
- Dexie: nueva `version(4)` con tablas de tarjetas y de historial, y prueba de migración desde la 3.
- `ts-fsrs` solo se usa desde un módulo de dominio (`src/domain/`) que envuelve la librería; el resto de la app no la importa.
- Coste cero; funciona sin conexión.

## 6. Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| **A. `ts-fsrs` con tarjetas separadas por dirección (elegido)** | Una tarjeta FSRS por palabra y tipo (reconocer, producir); tablas nuevas en IndexedDB; mazos en JSON | Fiel a cómo se olvida cada dirección; algoritmo moderno (el de Anki) | Una dependencia nueva (pequeña, MIT) |
| B. Sistema propio tipo Leitner | Cajas de 1, 3, 7… días | Sin dependencias | Repasa de más lo fácil y de menos lo difícil |
| C. `ts-fsrs` con una tarjeta por palabra que cambia de modo | Un solo calendario | Menos datos | El calendario de reconocer no vale para producir |

Jorge eligió **A** y aprobó instalar `ts-fsrs`. Antes decidió: tarjetas de reconocer y producir (C), significado con definición en inglés + traducción al español (A), y tarjetas propias para palabras fuera de los mazos (A).

## 7. Diseño

### 7.1 Contenido

`content/<level>/vocabulary/<id>.json`, un archivo por tema. *Decisión del controlador:* el id del mazo sigue la convención del repositorio con `deck` como tipo (`b1-vocabulary-deck-0001`) y el archivo se llama `<id>.json`; el tema va en el campo `topic`:

- `id`, `level`, `topic`, `title`, `source`;
- `words`: lista de `{ id, word, partOfSpeech, definition, translation, example, answer, accepted? }`, donde `example` contiene `___` en el lugar de `answer` (la forma tal como aparece en la frase, p. ej. "reliable") y `accepted` lista variantes válidas (ortografía británica/americana…).
- Ids de palabra: *decisión del controlador*, espacio propio con la forma `<level>-word-<palabra>-<categoría>` (p. ej. `b1-word-reliable-adj`), únicos entre todas las palabras de todos los mazos (el validador lo comprueba). Son claves en IndexedDB: **no se renombran** una vez publicados.
- El validador comprueba el esquema, ids únicos, que `example` tiene exactamente un hueco, y que la palabra es del nivel o inferior según CEFR-J (con lista de excepciones por mazo si hace falta).

### 7.2 Datos

- `VocabCard { id: string; wordId: string; kind: 'recognise' | 'produce'; source: 'deck' | 'own'; fsrs: FsrsState; createdAt: number }` donde `FsrsState` es la parte serializable de la tarjeta de `ts-fsrs` (due, stability, difficulty, reps, lapses, state, last_review…).
- `OwnWord { id; level; word; translation; definition?; example?; answer?; createdFrom: { activity; taskId }; createdAt }` para las tarjetas propias. *Decisión del controlador:* `example` es la frase del ejercicio con la forma tocada sustituida por `___`, y `answer` es esa forma tal cual (p. ej. "relied"); al producir se aceptan `answer` y `word`. Solo hay tarjeta de producir si hay `example`; la pista es la definición si existe y, si no, la traducción al español.
- `ReviewLog { id; cardId; wordId; kind; rating: 1|2|3|4; reviewedAt; elapsedMs? }`.
- *Decisión del controlador, borrados:* borrar una palabra propia borra sus tarjetas **y** su historial (el usuario la descarta). Si una palabra desaparece de un mazo en una actualización, sus tarjetas e historial se conservan pero no entran en las sesiones.
- `VocabSettings` en `Settings`: `newPerDay` (10), `activeTopics: string[]` por nivel. **Por defecto ningún tema activo** (decisión de Jorge): la primera vez que entra en Vocabulario se le muestran los temas del nivel para que marque los que quiere; hasta entonces la sesión solo tiene las palabras añadidas desde ejercicios.
- Repositorio `VocabRepository` (memoria + Dexie, contrato compartido): tarjetas, palabras propias, historial, consultas de "vencidas a fecha X", "nuevas introducidas hoy". Dexie `version(4)`.

### 7.3 Dominio (`src/domain/vocab/`)

- Envoltorio de `ts-fsrs`: `newCard(now)`, `review(card, rating, now)` → nueva tarjeta + log; conversión a/desde `FsrsState` serializable (fechas como epoch ms).
- `buildSession(cards, words, settings, now)`: vencidas (más atrasadas primero) + nuevas hasta el límite diario, sin repetir palabra en la misma sesión en los dos tipos.
- `shouldUnlockProduce(recogniseCard)`: estabilidad ≥ 7 días.
- `checkTypedAnswer(input, answer, accepted)`: normaliza mayúsculas, espacios y apóstrofos; acepta variantes.

### 7.4 Pantallas

- **Vocabulario (inicio):** tarjetas que tocan hoy, botón "Repasar hoy", temas del nivel con interruptor de activo y su progreso (aprendidas / total), lista de palabras propias (editar, borrar).
- **Sesión:** una tarjeta cada vez (reconocer o producir), contador `n / total`, fin con resumen. Funciona sin conexión.
- **Añadir desde ejercicios:** en la revisión de reading (texto) y listening (transcripción), las palabras se pueden tocar; una hoja/diálogo muestra la palabra, si está en un mazo ("Añadir a mis repasos") o el formulario de tarjeta propia.
- **Ajustes:** palabras nuevas al día.
- **Portada:** "N tarjetas para hoy".

## 8. Lo que queda al constructor

- La lista concreta de temas y palabras del lote B1 (propias, revisadas).
- La forma exacta de tocar palabras en el texto (botones por palabra, accesibles con teclado).
- Cómo mostrar el progreso por tema.

## 9. Riesgos y foco de revisión

- **Migración a la versión 4** sin tocar intentos ni grabaciones.
- **Fechas y zonas horarias**: "hoy" según la hora local; una sesión a medianoche no debe duplicar ni perder tarjetas.
- **Tarjetas propias sin frase** (no pueden tener tarjeta de producir).
- **Accesibilidad de las palabras tocables** en textos largos (no convertir el texto en cientos de tabuladores sin control).
- **360 px** en la tarjeta de producir con teclado del móvil abierto.
