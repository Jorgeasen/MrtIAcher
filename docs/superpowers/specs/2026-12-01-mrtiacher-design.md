# MrtIAcher — Documento de diseño

- **Fecha:** 2026-12-01
- **Estado:** borrador para aprobación
- **Repositorio:** https://github.com/Jorgeasen/MrtIAcher (público)

## 1. Intención y porqué

Jorge quiere obtener los certificados **B1 y B2 de inglés de la Escuela Oficial de Idiomas (EOI) de Andalucía**. Se considera ya B1 (series en VO, años de academia, reuniones de trabajo en inglés). La app tiene dos propósitos a la vez:

1. **Prepararse de verdad** para las pruebas de certificación, replicando su formato real.
2. **Ser un proyecto de portfolio para el CV**: código limpio, flujo profesional (ramas, PRs, CI/CD, tests) y una arquitectura que demuestre criterio.

No hay fecha de examen: se construye **completa desde el principio**, sin presión por un MVP recortado.

## 2. Objetivos

- Cubrir las **5 actividades de lengua** de la prueba de certificación (RD 1041/2017, Decreto 499/2019 de Andalucía y su normativa de desarrollo):
  1. Comprensión de textos orales (listening)
  2. Comprensión de textos escritos (reading)
  3. Producción y coproducción de textos escritos (writing)
  4. Producción y coproducción de textos orales (speaking: monólogo + diálogo)
  5. Mediación (escrita y oral)
- Para cada actividad: **práctica libre** por tareas y **simulacros cronometrados** con el formato andaluz.
- Niveles **B1 y B2** desde el diseño (el contenido puede llegar por lotes, pero el modelo soporta ambos niveles desde el día 1).
- **Speaking conversacional** como pieza estrella (ver §6.4).
- **Vocabulario con repaso espaciado.**
- **Panel de progreso** por destreza y nivel, que indique dónde flojea respecto a los mínimos de aprobado.
- **PWA** instalable en PC y móvil, funcional sin conexión (salvo lo que dependa del navegador, p. ej. reconocimiento de voz).
- Flujo de ingeniería profesional (§8).

## 3. No-objetivos (por ahora)

- **Sin API de pago de IA.** Ni Claude API ni otras. Se revisará más adelante analizando costes.
- **Sin cuentas ni backend.** Usuario único; datos en el navegador.
- **Sin modelo de IA local en el navegador** (WebLLM) en esta fase; queda como enchufe futuro.
- Sin app nativa ni publicación en tiendas.
- Sin otros idiomas ni otros niveles (A2, C1).

## 4. Anti-objetivos (sería un fracaso aunque "funcione")

- Ejercicios que **no se parezcan al examen real de Andalucía** (formato, tipología, duración, criterios).
- Contenido con errores de inglés o de nivel mal calibrado (un "B2" que es A2).
- Una arquitectura que obligue a **rehacer** la app para añadir cuentas, otro motor de conversación o la API.
- Un repo que no luzca en un CV: sin tests, sin CI, commits caóticos.

## 5. Restricciones

- **Coste cero recurrente.** Herramientas: plan Claude Team de Jorge (claude.ai y Claude Code), GitHub gratuito.
- **El contenido lo genera Claude Code en tiempo de desarrollo** y se guarda en el repo. La app nunca llama a una IA en tiempo de ejecución.
- La corrección con IA (writing, mediación, speaking conversacional) ocurre **en claude.ai**, fuera de la app, mediante prompts que la app prepara para copiar y pegar.
- APIs del navegador: Web Speech API (`speechSynthesis` para voz, `SpeechRecognition` para dictado). El reconocimiento solo es fiable en Chrome/Edge; la app debe degradar con elegancia en otros navegadores.
- Contenido con derechos: los exámenes oficiales de la Junta se usan como **referencia de formato**, no se copian en el repo salvo que su licencia lo permita.

## 6. El producto

### 6.1 Formato del examen (tarea de investigación previa)

Antes de generar contenido hay que fijar el **formato vigente en Andalucía** para B1 y B2: número de tareas por actividad, tipología de cada tarea (opción múltiple, emparejar, huecos, verdadero/falso…), duraciones, extensión de textos escritos, mínimos para superar (se ha visto un 50 % por actividad en B1; falta confirmar la nota global y B2) y rúbricas de producción y mediación.

Fuentes: BOJA (Decreto 499/2019, orden de evaluación y resoluciones de convocatoria), [página de pruebas de certificación de la Junta](https://www.juntadeandalucia.es/organismos/educacion/areas/ensenanzas-escolarizacion/idiomas/paginas/pruebas-certificacion-idiomas.html), guías del candidato y modelos de examen publicados.

**Estado:** la investigación está hecha (Hito 2). Los resultados, con sus fuentes y lo que queda sin confirmar, están en `docs/exam-format/README.md` (normas comunes) y en los documentos por nivel.

**Entregable:** `docs/exam-format/README.md`, `andalucia-b1.md` y `andalucia-b2.md`, más su traducción a configuración (`content/exam-specs/*.json`) que la app usa para montar simulacros y calcular aprobado/no apto. **Si la normativa cambia, se cambia la configuración, no el código.**

### 6.2 Reading y listening

- Cada ejercicio es un texto o audio más una o varias tareas del tipo que marque la especificación de formato.
- **Listening:** el audio se **pregenera en tiempo de desarrollo** con **Piper TTS** (motor local y gratuito, con voces británicas y americanas, varias voces para los diálogos) a partir de guiones guardados en el repo. Los archivos de audio (formato comprimido, p. ej. Opus/MP3) se versionan con el contenido y los cachea el service worker. Así el audio es idéntico en todos los dispositivos y funciona sin conexión. `speechSynthesis` queda solo para el speaking. Hay control de reproducciones (el examen permite un número limitado de escuchas) y modo examen sin transcripción. La transcripción solo se muestra después de corregir.
- Corrección automática e instantánea, con una explicación por pregunta.

### 6.3 Writing y mediación

- Tarea con instrucciones, extensión objetivo y contador de palabras en vivo; temporizador en modo examen.
- Al terminar, la app genera un **"paquete de corrección"**: la tarea, el texto de Jorge, la rúbrica oficial adaptada y unas instrucciones para Claude. Se copia con un botón para pegarlo en claude.ai.
- Jorge puede pegar de vuelta la nota y el feedback, que quedan guardados en su historial y alimentan el panel de progreso. Ese paso es opcional y manual.
- Mediación: textos fuente **en inglés** (en los exámenes oficiales de 2024-2026 la fuente y la salida son en inglés) y una tarea de transmitir, resumir o adaptar para un destinatario.

### 6.4 Speaking

Diseño basado en un **"compañero de conversación" intercambiable** (interfaz `ConversationPartner`). Dos implementaciones ahora:

1. **Diálogos guionizados (dentro de la app).** Como en la EOI la coproducción oral se hace **entre dos candidatos**, la app hace de **compañero de examen** (negociar, ponerse de acuerdo, intercambiar opiniones), y el examinador solo da las instrucciones iniciales y de cierre. La ramificación se basa en palabras clave o en la intención detectada en la transcripción, siguiendo las tareas reales de coproducción oral. La voz del compañero sale de `speechSynthesis` y lo que dice Jorge se recoge con `SpeechRecognition`. También incluye **monólogos** con tiempo de preparación y de exposición como en el examen. Al terminar se calculan métricas: tiempo hablado, palabras por minuto, pausas largas, y vocabulario y conectores del nivel usados frente a los esperados. Se guarda la transcripción y, si el navegador lo permite, la grabación (`MediaRecorder`) para escucharse.
2. **"Pase de examinador" para claude.ai.** La app genera la tarjeta de la tarea y un prompt de sistema para que Claude actúe como **compañero de examen** en la coproducción (o como examinador en el monólogo) de la EOI de Andalucía, en conversación por modo voz, y al final evalúe con la rúbrica. Se copia con un botón; el resultado se puede registrar manualmente igual que en writing.

**Mediación oral:** funciona igual que el monólogo (texto fuente, preparación, grabación, transcripción y métricas) y tiene también su pase para claude.ai. La investigación de §6.1 ha confirmado que el examen andaluz la incluye: es una de las tres tareas de la parte oral.

Los enchufes futuros (WebLLM local, Claude API) implementan la misma interfaz sin tocar la interfaz de usuario.

### 6.5 Vocabulario

- Mazo de vocabulario por nivel (B1/B2) y por tema, generado y revisado en el repo.
- Repaso espaciado con **FSRS** (librería `ts-fsrs`, MIT).
- Las palabras falladas en ejercicios se pueden añadir al mazo con un clic.

### 6.6 Simulacros

- Un simulacro reúne tareas de las 5 actividades según `exam-specs`, con tiempos reales y sin ayudas.
- El resultado se presenta como en la EOI: puntuación por actividad, si supera el mínimo de cada una y si llega a la nota global. Las actividades que dependen de corrección externa quedan "pendientes" hasta que se registre su nota.

### 6.7 Progreso

- Panel por nivel y actividad: evolución de notas, distancia al mínimo de aprobado, racha de práctica y tarjetas de vocabulario pendientes.
- **Exportar e importar** todo el progreso a un archivo JSON, para pasarlo entre PC y móvil y como copia de seguridad.

### 6.8 Idioma de la interfaz

- **Contenido (decisión de Jorge):** las explicaciones de cada ejercicio y las tarjetas de vocabulario están **solo en inglés**, en un inglés sencillo adaptado al nivel. Los esquemas de contenido no llevan campos bilingües.
- **Interfaz y notas generales de gramática:** en inglés, con versión en español (capa de i18n desde el inicio). Esto fue propuesta del diseñador.

## 7. Arquitectura (enfoque A, elegido)

### 7.1 Enfoques considerados

| Enfoque | A favor | En contra | Decisión |
|---|---|---|---|
| **A) React + TS + Vite (PWA)** | Lo más demandado en ofertas; encaja con una app sin servidor; ecosistema enorme | — | **Elegido** |
| B) Next.js como web estática | Suena a "proyecto completo" | Su fuerte es el servidor, que no se usaría; complejidad sin beneficio | Descartado |
| C) Svelte/SvelteKit | Ligero y agradable | Menos tirón en el CV en España y menos librerías | Descartado |

### 7.2 Stack

- **React 19 + TypeScript (strict) + Vite**, con `vite-plugin-pwa` (service worker y manifest).
- **Enrutado:** React Router.
- **Estado de la interfaz:** estado local y Context. Una librería ligera (Zustand) solo si hace falta.
- **Persistencia:** IndexedDB vía **Dexie**, siempre detrás de interfaces de repositorio (`ProgressRepository`, `VocabRepository`, `AttemptRepository`…). La interfaz no conoce Dexie. Añadir cuentas significa una implementación nueva de esos repositorios (p. ej. Supabase) más la sincronización.
- **Validación de contenido:** esquemas **Zod**, compartidos por el validador del CI y por la app al cargar contenido.
- **Estilos:** a criterio del constructor (propuesta: Tailwind CSS). Diseño responsive con prioridad para el móvil.
- **Tests:** Vitest + Testing Library (unitarios y de componentes); Playwright (extremo a extremo, incluido un simulacro completo con voz simulada).
- **Calidad:** ESLint, Prettier, `tsc --noEmit`.
- **Gestor de paquetes:** pnpm.

### 7.3 Estructura orientativa

```
content/                 # contenido como código (JSON), validado por Zod
  exam-specs/            # formato oficial por nivel
  b1/{reading,listening,writing,speaking,mediation,vocab}/
  b2/...
  rubrics/
docs/
  exam-format/           # investigación del formato andaluz
  superpowers/specs/     # documentos de diseño
src/
  domain/                # tipos, lógica de corrección y puntuación, FSRS (sin React)
  content/               # carga y validación del contenido
  data/                  # interfaces de repositorio e implementación Dexie
  speech/                # envoltorio de Web Speech API y MediaRecorder
  conversation/          # interfaz ConversationPartner e implementaciones
  prompts/               # generadores de paquetes de corrección y pases de examinador
  features/              # pantallas por módulo
  ui/                    # componentes compartidos
scripts/validate-content.ts
```

El código de `domain/` es puro y está muy testeado (puntuación, aprobado/no apto, FSRS, métricas de speaking).

### 7.4 Flujo de contenido

1. Jorge (o Claude Code a petición suya) abre una rama `content/<lote>`.
2. Claude Code genera el lote siguiendo `exam-specs` y las guías de estilo de contenido (nivel MCER, tipología, temática variada y realista).
3. Se generan los audios de listening con Piper (`pnpm generate:audio`).
4. `pnpm validate:content` se ejecuta en local y en el CI: esquemas Zod, longitudes y una **comprobación de nivel MCER obligatoria** (bloquea el merge si un texto se sale del rango de su nivel). La comprobación usa un clasificador como el [CEFR-English-Level-Predictor](https://github.com/AMontgomerie/CEFR-English-Level-Predictor) (MIT) o una heurística equivalente basada en listas de vocabulario por nivel y legibilidad. La herramienta concreta la elige el constructor, pero el control es obligatorio.
5. **Revisión de contenido por un agente de Claude** (subagente de Claude Code con instrucciones de revisor de exámenes EOI): corrección del inglés, adecuación al nivel, fidelidad al formato y respuestas inequívocas. Sus hallazgos se resuelven antes de pedir la revisión de Jorge.
6. PR, revisión final de Jorge y merge.

Jorge se considera B1, así que **no es el único filtro de calidad**; los pasos 4 y 5 existen para eso.

## 8. Ingeniería y flujo de trabajo

- **Ramas:** GitHub Flow. `main` protegida (solo vía PR con el CI en verde) y ramas `feat/…`, `fix/…`, `content/…`, `docs/…`, `chore/…`.
- **Commits:** Conventional Commits. Merge con squash.
- **CI (GitHub Actions) en cada PR:** instalación, lint, chequeo de tipos, tests unitarios, validación de contenido, build y Playwright.
- **CD:** en cada push a `main`, despliegue en **GitHub Pages**.
- **Versionado:** SemVer con changelog generado a partir de los commits (p. ej. release-please). A criterio del constructor.
- **Repo:** README (qué es, capturas, enlace a la demo, stack, cómo ejecutarlo), LICENSE (**MIT**), `CLAUDE.md` con las convenciones del proyecto, plantillas de PR e issues, Dependabot.
- **Metodología:** Superpowers (spec → plan → TDD → subagentes → code review).

## 9. Hitos sugeridos

Orden orientativo; el plan detallado lo fijará `writing-plans`.

1. **Cimientos:** repo, tooling, CI/CD, esqueleto PWA desplegado, capa de datos, i18n.
2. **Investigación del formato** (§6.1), `exam-specs` y rúbricas.
3. **Motor de ejercicios:** esquemas de contenido, reading y listening con corrección.
4. **Writing y mediación** con paquetes de corrección y registro de notas.
5. **Speaking:** envoltorio de voz, diálogos guionizados, monólogos y pase de examinador.
6. **Vocabulario con FSRS.**
7. **Simulacros y panel de progreso, exportar e importar.**
8. **Contenido B1 completo; después B2.**

## 10. Qué queda a criterio del constructor

- Librería de estilos y sistema visual concreto.
- Algoritmo concreto de ramificación de los diálogos guionizados (palabras clave, similitud…), siempre que sea determinista y testeable.
- Cifras exactas de las métricas de speaking y sus umbrales orientativos por nivel.
- Herramienta de changelog y detalles del pipeline.
- Volumen inicial de contenido por lote.
