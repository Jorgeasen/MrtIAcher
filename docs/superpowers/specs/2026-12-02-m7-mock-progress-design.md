# Hito 7 — Simulacros, progreso y copia de seguridad: documento de diseño

- **Fecha:** 2026-12-02
- **Estado:** borrador para aprobación
- **Spec general:** `docs/superpowers/specs/2026-12-01-mrtiacher-design.md` (§6.6, §6.7, hito 7 de §9)
- **Hitos que reutiliza:** secciones de reading/listening (M3), writing (M4), speaking y mediación oral (M5), vocabulario (M6); `computeExamResult` (M2).

## 1. Intención

Que Jorge sepa **cómo de cerca está del apto** y pueda **ensayar el examen completo**. Además, que su progreso **no se pierda** y pueda pasarlo entre el PC y el móvil. Tres piezas:

1. **Simulacro** del examen completo, como en la EOI, que puede hacerse todo seguido o por partes según le convenga en cada momento.
2. **Panel de progreso** con la nota estimada, la evolución, la racha y el vocabulario.
3. **Exportar e importar** todo el progreso a un archivo, combinando los datos de los dos dispositivos.

## 2. Objetivos

1. **Simulacro con dos partes** (decisión de Jorge):
   - **Escrita:** reading → listening → writing (con su mediación escrita), cada una con su tiempo oficial, usando las pantallas de sección existentes. **Entre actividades se puede hacer una pausa**; dentro de una actividad el reloj sigue como hoy.
   - Al terminar la escrita, el usuario elige **"Hacer ahora la parte oral"** o **"Dejarla para otro día"**; el simulacro queda abierto hasta completar la oral.
   - **Oral:** la sección de speaking (monólogo, diálogo y mediación oral) tal como existe.
   - **Resultado como en la EOI** con `computeExamResult`: nota de cada actividad (reading, listening, writing, speaking, mediación), mínimo de 5 en cada una, media ≥ 6,5 para apto. Las actividades corregidas en claude.ai quedan **pendientes** hasta registrar su nota; el resultado se completa solo cuando llegan.
   - Las secciones hechas dentro de un simulacro **cuentan también** para el progreso.
2. **Nota estimada** (siempre visible en Progreso): con la **sección más reciente corregida** de cada actividad (fuera o dentro de un simulacro) calcula "Hoy serías: Apto / No apto / Pendiente" y señala qué actividad frena. La mediación usa la combinada (oral /20 + escrita /20) de M5.
3. **Panel de progreso** (pantalla "Progreso" del menú, nivel objetivo):
   - nota estimada y, por actividad, nota y distancia a 5 y a 6,5;
   - evolución de las notas de cada actividad en las últimas semanas (gráfico sencillo);
   - **racha**: días seguidos con alguna práctica (sección o intento terminado, o repaso de vocabulario) y calendario de las últimas semanas;
   - vocabulario: tarjetas para hoy, palabras aprendidas y en aprendizaje;
   - lista de simulacros con fecha, resultado y pendientes.
4. **Exportar / importar** (decisión de Jorge: **combinar**):
   - "Exportar mi progreso" descarga un archivo JSON con versión: intentos, notas, ajustes, simulacros, tarjetas, palabras propias e historial de repasos. **Sin grabaciones** (pesan mucho y solo sirven en el dispositivo donde se hicieron).
   - "Importar" lee un archivo y **combina**: se conservan los datos de los dos dispositivos; si un mismo elemento existe en ambos, gana la versión más reciente según una regla por tipo (§7.4). Muestra antes un resumen de lo que añadirá o actualizará y pide confirmación.

## 3. No-objetivos

- Sincronización automática en la nube o cuentas (más adelante, si acaso).
- Convocatoria extraordinaria (septiembre) en la interfaz: la lógica existe (M2) pero no se muestra en este hito.
- Exportar grabaciones.
- Estadísticas avanzadas (tiempo de estudio, previsiones de FSRS).

## 4. Anti-objetivos

- **Perder datos al importar**: un archivo dañado, de otra versión o de otra app no debe borrar ni estropear nada; si algo falla, no se aplica nada.
- **Un simulacro que se pierde** por cerrar la app entre actividades.
- **Notas engañosas**: la nota estimada nunca mezcla niveles ni inventa notas que faltan (pendiente es pendiente).
- **Racha injusta**: un día cuenta según la hora local.

## 5. Restricciones

- Las de `CLAUDE.md` (TS strict, UI sin Dexie, dominio puro, i18n en/es, 360 px, sin dependencias nuevas salvo que se justifiquen).
- Dexie: nueva `version(5)` con la tabla de simulacros y su prueba de migración desde la 4.
- Gráficos con SVG propio (sin librería de gráficos).
- El cálculo de nota estimada, racha y combinación de importación son funciones puras en `src/domain/`.

## 6. Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| **A. El simulacro enlaza las secciones existentes (elegido)** | Una ficha `MockExam` guarda el orden, la parte y los ids de los intentos de sección; cada actividad usa su pantalla de sección; el progreso se calcula al vuelo; importar combina por tipo | Reutiliza lo ya probado; poco código nuevo | Una tabla nueva |
| B. Un intento gigante con todas las tareas | Todo el simulacro en un registro | Un solo registro | Rehacer reloj, guardado y corrección de cada actividad |
| C. Como A guardando el progreso calculado | Totales precalculados | Carga algo más rápida | Totales que mantener al día (también al importar) |

Jorge eligió **A**. Antes decidió: las dos maneras de hacer el simulacro (todo seguido o por partes) más la nota estimada, pausas entre actividades, e importar combinando, sin grabaciones.

## 7. Diseño

### 7.1 Datos

- `MockExam { id; level; startedAt; status: 'written' | 'oral-pending' | 'oral' | 'completed' | 'abandoned'; steps: { activity: 'reading' | 'listening' | 'writing' | 'speaking'; attemptId?: string }[]; current: number; finishedAt? }`. Repositorio `MockExamRepository` (memoria + Dexie `version(5)`, contrato compartido). *Decisiones del controlador:*
  - el simulacro solo guarda referencias; las notas viven en los intentos;
  - estados: `written` = parte escrita en curso (también entre actividades); `oral-pending` = escrita terminada, oral sin empezar; `oral` = oral en curso; `completed` = oral terminada (aunque falten notas por llegar); `abandoned`. Un simulacro está **abierto** si no está `completed` ni `abandoned`; como mucho uno abierto a la vez.
- Los intentos de sección ganan `mockExamId?: string`. *Decisión del controlador:* una sección de simulacro y una sección suelta de la misma actividad **pueden estar en curso a la vez**; `getInProgress(activity)` ignora las de simulacro, y el simulacro busca las suyas por `mockExamId` (índice en Dexie).

### 7.2 Flujo del simulacro

- **Inicio** (`/mock`): explica las dos partes y empieza la escrita. Si hay un simulacro abierto, ofrece continuarlo (o abandonarlo con confirmación).
- **Paso**: abre la sección de la actividad (las páginas de sección actuales en "modo simulacro": al terminar vuelven al simulacro en lugar de a los resultados sueltos).
- **Entre actividades**: pantalla del simulacro con lo hecho, la siguiente actividad y "Continuar". Cerrar la app aquí no pierde nada.
- **Actividad abandonada o sin entregar** (decisión de Jorge, B): la pantalla del simulacro ofrece **"Repetir esta actividad"** (nueva sección para ese paso; `steps[i].attemptId` pasa a la nueva) o **"Contarla como no presentada"** (la actividad entra en `computeExamResult` como `'absent'` y el simulacro sale no apto, como en la EOI). El simulacro continúa con las demás actividades.
- **Fin de la escrita**: "Hacer ahora la parte oral" / "Dejarla para otro día".
- **Resultado**: tabla tipo EOI con las cinco actividades; las pendientes enlazan a su corrección (writing, speaking). Se actualiza al registrar notas.

### 7.3 Progreso (`src/domain/progress/`)

- `estimatedResult(attempts, level, spec)`: *decisión del controlador:* por actividad, la **sección más reciente que esté completamente corregida** (si hay una más nueva pendiente de nota, se indica "hay una más reciente pendiente de corregir"); si no hay ninguna, la actividad queda pendiente. La mediación usa **la misma regla que la página de Mediación** (última mediación oral y escrita corregidas de cualquier intento), para que las dos pantallas muestren lo mismo. Después, `computeExamResult`.
- `markHistory(attempts, level)`: serie (fecha, nota) por actividad.
- `streak(days, today)`: días locales con práctica (intentos terminados + repasos de vocabulario).
- Pantalla `/progress` con esas piezas y el resumen de vocabulario (reutiliza los hooks de M6).

### 7.4 Exportar / importar (`src/data/backup/`)

- Formato: `{ app: 'mrtiacher', format: 1, exportedAt, data: { settings, attempts, mockExams, vocabCards, ownWords, reviewLogs } }`. Validación con Zod; cada fila pasa por los mismos `sanitize*` que usa la base de datos.
- **Reglas de combinación** (*decisiones del controlador*, función pura `mergeBackup(local, incoming)`):
  - intentos: por id; gana el más avanzado con el orden en curso < abandonado < completado y, a igualdad, el de corrección (`gradedAt`) o fin (`finishedAt`) más reciente (así un intento abandonado en un dispositivo no revive en el otro);
  - simulacros: por id; gana el más avanzado y, a igualdad, el de `finishedAt`/`startedAt` más reciente;
  - tarjetas: por id; gana la de `lastReview` más reciente (o más `reps`);
  - palabras propias: por id; gana la de `createdAt` más reciente si difieren;
  - historial de repasos: unión por id;
  - ajustes: se conservan los locales (idioma, nivel, transcripción) y se combinan los temas activos (unión).
- *Decisión del controlador:* no se guarda registro de borrados. Una palabra propia borrada en un dispositivo vuelve si se importa un archivo del otro que aún la tiene; se documenta en la pantalla de importar.
- Importar: leer → validar → calcular la combinación → mostrar el resumen (nuevos / actualizados por tipo) → confirmar → escribir todo en **una transacción** (o nada).

## 8. Lo que queda al constructor

- El aspecto del gráfico y del calendario de racha.
- Cómo encaja exactamente el "modo simulacro" en las páginas de sección existentes (parámetro de ruta o contexto).
- El nombre del archivo exportado.

## 9. Riesgos y foco de revisión

- Archivo de importación inválido, de otra versión, vacío o enorme.
- Importar dos veces el mismo archivo (debe ser idempotente).
- Un simulacro con una sección abandonada o con una sección suelta en curso a la vez.
- Migración a la versión 5.
- 360 px en Progreso (gráfico y tabla).
