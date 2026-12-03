# Rediseño visual: diseño

Fecha: 2026-12-03. Estado: borrador para revisión de Jorge.

## 1. Intención y porqué

La app cumple todo lo previsto (hitos M1–M8), pero Jorge la ve **sosa**:
- usa los grises e índigo por defecto de Tailwind, sin tipografía propia;
- el Inicio solo muestra el título y las palabras pendientes;
- en el móvil, las 10 secciones van en una fila que se desplaza de lado.

La quiere más atractiva antes de usarla a diario unos días para preparar la EOI. La usarán él (Android) y su mujer (iPhone), sobre todo en el móvil y en sesiones cortas.

El rediseño debe dar a la app una identidad propia y hacer el Inicio útil desde el primer vistazo, sin cambiar cómo funciona nada.

## 2. Objetivos

- **Identidad visual coherente** en todas las pantallas, con la dirección elegida (§5): cabecera azul cobalto con patrón de azulejo, saludo con serifa, botón principal en amarillo azafrán y un color propio por destreza.
- **Inicio útil:**
  - saludo con nombre;
  - días que quedan para el examen;
  - «Para hoy»: palabras para repasar, la destreza que más flojea y el último simulacro;
  - «Tus destrezas»: la nota de cada una frente al aprobado.
- **Navegación cómoda en el móvil:** barra inferior con 5 destinos.
- **Nombre y fecha del examen** en Ajustes. Ambos opcionales, por dispositivo e incluidos en la copia de seguridad.

## 3. No-objetivos

- No cambia ninguna lógica de práctica, corrección, simulacro, vocabulario ni progreso.
- Sin modo oscuro, por ahora.
- Sin ilustraciones ni imágenes nuevas, salvo los iconos de la barra y las destrezas.
- Sin animaciones decorativas. Solo transiciones breves que respondan a una acción.
- No se rehace la página de Progreso; solo hereda el nuevo estilo.

## 4. Anti-objetivos

- Que parezca una plantilla genérica: tarjetas idénticas con sombra gris, etiquetas en mayúsculas o degradados de adorno.
- Romper algo que funciona: e2e en rojo, scroll horizontal a 360 px, textos fuera de i18n, contraste insuficiente.
- Depender de internet para el aspecto, por ejemplo fuentes cargadas de Google Fonts. La app debe seguir funcionando sin conexión.
- Imitar la imagen oficial de la Junta de Andalucía. El azulejo es una inspiración, no su logotipo ni su verde.

## 5. Dirección visual (decidida con Jorge)

Elegida entre tres propuestas con maquetas: un híbrido de «Destrezas» con la cabecera y el «Para hoy» de «Azulejo», con el saludo en serifa. Las maquetas están en `.superpowers/brainstorm/…/content/` (`hibrido.html`, `pantallas-v2.html`) y no se suben al repo.

### 5.1 Paleta

| Token | Valor | Uso |
|---|---|---|
| `cobalt` | `#123c8c` | Cabecera, elemento activo de la barra, enlaces |
| `ink` | `#0f2340` | Texto principal |
| `saffron` | `#f2b632` | Botón principal, nivel (B1/B2) y llamadas a la acción. Texto encima siempre `ink` |
| `canvas` | `#f6f8fb` | Fondo de la app |
| `surface` | `#ffffff` | Tarjetas de contenido (textos, preguntas, «Para hoy») |
| `line` | `#e3e9f3` | Separadores y bordes suaves |

Colores por destreza: fondo claro con texto `ink`. Se usan en Practicar, en el Inicio, en la franja de cabecera de cada tarea y en Progreso.

| Destreza | Fondo | Acento (franja, migas, iconos) |
|---|---|---|
| reading | `#ffd3bf` | a definir por el constructor, más oscuro y con contraste ≥ 4,5:1 sobre blanco |
| listening | `#bfe6ea` | ídem |
| writing | `#ffe7a3` | ídem |
| speaking | `#d3efcc` | ídem |
| mediation | `#e3d8fb` | ídem |

Para los estados se conservan los significados actuales (error, aviso, correcto). Se ajustan a la paleta siempre que el contraste siga cumpliendo AA.

### 5.2 Tipografía

- **Young Serif:** saludo del Inicio y título (h1) de cada pantalla.
- **Archivo:** texto general.
- **Archivo Narrow:** nombres de destreza y etiquetas compactas.

Las tres tienen licencia OFL. Se sirven desde la app con paquetes `@fontsource`, quedan precacheadas y funcionan sin conexión. El crédito va donde ya están los demás créditos, si la licencia lo pide.

### 5.3 Patrón de azulejo

Solo en la cabecera: puntos y arcos en blanco semitransparente sobre `cobalt`, hechos con CSS (degradados radiales), sin imágenes. Es el único elemento decorativo de la app.

### 5.4 Pantallas tipo (móvil, 360 px y más)

**Inicio:**

```
┌──────────────────────────────┐
│ MrtIAcher          [B2] (⚙) │  cabecera cobalto + azulejo
│ Buenas tardes, Jorge         │  Young Serif
│ Te quedan 12 días…           │
├─┌──────────────────────────┐─┤
│ │ Para hoy                 │ │  tarjeta blanca que monta sobre la cabecera
│ │ 14 palabras…   [Repasar] │ │
│ │ Lo que más flojea  (List)│ │
│ │ Último simulacro   Apto  │ │
│ └──────────────────────────┘ │
│ Tus destrezas                │
│ [Lectura ][Compr. oral]      │  rejilla 2 col, color por destreza,
│ [Escritura][Expr. oral]      │  barra con marca del mínimo de aprobado
│ [   Mediación (2 col)   ]    │
├──────────────────────────────┤
│ Inicio Practicar Palabras Simulacro Progreso │
└──────────────────────────────┘
```

**Practicar:** cabecera con el título «Practicar». Debajo, una fila por destreza con su color, su nombre y una línea que la describe; cada fila lleva a la pantalla actual de esa destreza.

**Tarea:**
- arriba, una franja de 6 px del color de la destreza;
- una cabecera blanca con la ruta («Lectura · Parte 1»), el título en Young Serif y unas etiquetas (tipo de tarea, número de preguntas, nivel);
- el texto en tarjeta blanca;
- el botón principal en `saffron`.

**Qué cabecera lleva cada pantalla** *(decisión del diseñador)*:
- La **cabecera cobalto grande** con el azulejo solo va en Inicio y Practicar.
- El resto de pantallas lleva una **cabecera compacta**: blanca, con el título en Young Serif y el icono de Ajustes. Son las listas de destreza, Palabras, Simulacro, Progreso y Ajustes.
- Las pantallas de **tarea** (práctica, sección cronometrada, paso de simulacro, revisión, intento de writing o speaking, sesión de vocabulario) llevan además la franja del color de la destreza. Las de vocabulario y simulacro usan `cobalt`.
- La **barra inferior** sigue visible en todas las pantallas, como hoy la navegación. No se bloquea durante simulacros ni secciones cronometradas, porque eso cambiaría el comportamiento. Las salidas protegidas que ya existen, como `AbandonButton`, siguen igual.

En escritorio (≥ md) se mantiene la barra lateral con los mismos 5 destinos más Ajustes. El contenido tiene un ancho máximo legible: menos de 80 caracteres por línea en los textos de lectura.

## 6. Navegación

Pasa de 10 destinos a 5:

| Destino | Ruta | Contiene |
|---|---|---|
| Inicio | `/` | El nuevo Inicio |
| Practicar | `/practice` (nueva) | Enlaces a `/reading`, `/listening`, `/writing`, `/speaking`, `/mediation`. Esas rutas no cambian |
| Palabras | `/vocabulary` | Sin cambios |
| Simulacro | `/mock` | Sin cambios |
| Progreso | `/progress` | Sin cambios |

- **Ajustes** (`/settings`): icono en la cabecera, con nombre accesible «Ajustes».
- **Barra inferior en el móvil:** fija, con icono y texto, y respeta el `safe-area-inset-bottom` del iPhone. El destino activo se marca con `cobalt` y peso, no solo con color.
- **Destino activo dentro de una destreza:** al estar en `/reading/...`, la barra marca Practicar.
- **Nivel en la cabecera:** la etiqueta [B1/B2] es solo informativa *(decisión del diseñador)*. El nivel objetivo se sigue cambiando en Ajustes.
- **Textos:** todos salen de i18n. En español, las destrezas se llaman como hoy: Lectura, Comprensión oral, Escritura, Expresión oral, Mediación. Las maquetas usaban los nombres en inglés.

## 7. Inicio: datos

Todo sale de lo que ya existe, sin lógica nueva de dominio:

- **Saludo:** según la hora local: «Buenos días» de 6 a 14, «Buenas tardes» de 14 a 21 y «Buenas noches» el resto. Añade el nombre si existe.
- **Días para el examen:** diferencia de días naturales locales entre hoy y la fecha. Si quedan 0 días: «El examen es hoy». Si la fecha ya pasó o no hay fecha, no se muestra la línea.
- **Palabras para repasar:** el mismo `dueCount` de hoy, con un botón «Repasar» a `/vocabulary`. Si no hay ninguna pendiente, un texto que lo diga.
- **Lo que más flojea:** `holdingBack(...)` sobre la estimación de `useProgress`, enlazado a la pantalla de esa destreza *(casos límite: decisión del diseñador)*:
  - `kind: 'low'`: «Lo que más flojea: {destreza}».
  - `kind: 'pending'`: «Pendiente de nota: {destreza}», enlazado a donde se pone esa nota (los intentos de writing o speaking de esa destreza).
  - Sin datos todavía: una invitación a hacer la primera tarea.
  - `undefined` con datos: «Vas por encima del aprobado en todo».
- **Último simulacro:** el más reciente del nivel objetivo que no esté abandonado. Si no hay ninguno, un enlace para empezar uno *(casos límite: decisión del diseñador)*.
  - Terminado: su resultado (apto o no apto, o pendiente de notas), enlazado a su pantalla de resultado.
  - En curso: «En curso», enlazado para continuarlo.
- **Tus destrezas:** la nota estimada de cada destreza del nivel objetivo, sobre 10 como en Progreso, con la barra y la marca del mínimo por destreza (`minPerActivity` de la exam spec). Muestra «sin datos» o «pendiente» como ya hace Progreso.
- **Carga:** mientras cargan los datos, la cabecera y la estructura se ven enseguida y sus partes muestran «cargando». Si falla la carga, se usa el `LoadError` existente.

## 8. Ajustes: nombre y fecha del examen

- `Settings` gana `displayName?: string` (texto recortado, máximo 40 caracteres, vacío equivale a ausente) y `examDate?: string` (fecha ISO `YYYY-MM-DD`).
- `sanitizeSettings` valida ambos campos.
- La exportación los incluye.
- Al importar, `mergeSettings` hoy conserva los ajustes locales. Se añade una regla: el nombre o la fecha del archivo rellenan los del dispositivo solo si allí están vacíos *(decisión del diseñador)*. Así se recuperan en un móvil nuevo sin pisar lo que ya hay. La regla lleva tests y cuenta en el resumen de importación como ajuste actualizado.
- Si guardarlos en Dexie necesita cambiar el esquema, se añade una versión nueva sin tocar las existentes. Si los ajustes se guardan como un solo objeto, no hace falta.
- En Ajustes: dos campos, «Tu nombre» y «Fecha del examen», con un texto de ayuda que diga que son opcionales y se quedan en este dispositivo.

## 9. Restricciones (de `CLAUDE.md` y el proyecto)

- La UI no importa Dexie. `src/domain/` sigue puro.
- Todo texto visible pasa por i18n, en en y es.
- Sin scroll horizontal a 360 px, foco de teclado visible, `prefers-reduced-motion` respetado y contraste AA.
- Coste cero: las fuentes se sirven desde la app y no se añaden servicios.
- `check:pwa` sigue en verde. Las fuentes nuevas deben estar precacheadas y no deben inflar el trozo de entrada más de lo necesario.
- `theme_color` del manifiesto pasa a `cobalt`.
- Los tests y e2e existentes que buscan elementos por rol y nombre se actualizan solo donde cambie la navegación, por ejemplo los enlaces de la barra.

## 10. Enfoques considerados

1. **Paleta propia y piezas comunes (elegido):** tokens en el `@theme` de Tailwind v4 (colores, fuentes, colores de destreza), unas pocas piezas compartidas en `src/ui/` y la migración de todas las pantallas a ellas. Queda coherente y es fácil de cambiar después; a cambio es el PR más grande.
2. **Solo remapear colores de forma global:** rápido, pero las pantallas interiores quedarían a medio camino entre el estilo viejo y el nuevo. Descartado.

## 11. Entrega

Va en 2 o 3 PR. El plan fija el reparto exacto. Orientativo:
1. Base: tokens, fuentes, piezas comunes, nueva navegación y Practicar.
2. Inicio y Ajustes: nombre y fecha del examen.
3. Migración de las pantallas interiores (tareas, secciones, simulacro, vocabulario, progreso, ajustes) a las piezas comunes.

Cada PR deja la app usable y coherente por sí misma.

## 12. Qué queda a criterio del constructor

- Los tonos de acento por destreza (§5.1), siempre que cumplan el contraste.
- La forma exacta de los iconos: SVG en línea y sencillos, sin librería pesada, o una ligera si se justifica.
- La lista y la API de las piezas comunes (cabecera, tarjeta, botón principal y secundario, barra de nota, chip, franja de destreza…), sin crear piezas que solo use una pantalla.
- El reparto final en PR y el orden de migración de las pantallas.
