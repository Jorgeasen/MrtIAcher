# MrtIAcher

[![CI](https://github.com/Jorgeasen/MrtIAcher/actions/workflows/ci.yml/badge.svg)](https://github.com/Jorgeasen/MrtIAcher/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

PWA para practicar los exámenes de inglés B1 y B2 de la EOI de Andalucía: reading, listening, writing, mediación, speaking y vocabulario, con simulacros y seguimiento del progreso.

> **Estado: en construcción.** Hito 1 (base del proyecto), hito 2 (formato de examen: documentación, esquema de contenido y puntuación), hito 3 (práctica y secciones completas de reading y listening, con el primer lote B1: 6 tareas de reading y 6 de listening; el reading B1 ya tiene 24 tareas (y el B2 otras 24) y el listening 24 con audio, 8 por hueco; el listening B2 tiene otras 24 con audio), hito 4 (writing con mediación escrita: práctica por tarea, sección completa con reloj, modo papel y corrección externa pegando la respuesta de Claude, con el primer lote B1: 2 tareas de producción y 2 de coproducción con mediación; el writing B1 ya tiene 16 tareas, 8 por hueco, y el B2 otras 16), hito 5 (speaking y mediación oral: práctica de monólogo, diálogo y mediación oral con preparación, grabación en el dispositivo y transcripción opcional, sección oral completa, pase de examinador para claude.ai en modo voz, control fonológico autoevaluado, rúbrica oral B1 y el primer lote B1: 2 monólogos, 2 diálogos y 2 mediaciones orales; el speaking y la mediación oral B1 ya tienen 24 tareas, 8 por hueco, y los B2 otras 24) e hito 6 (vocabulario con repetición espaciada FSRS: tarjetas de reconocer y de producir, sesión diaria con límite de palabras nuevas, temas a elegir, palabras añadidas desde la revisión de reading y listening, y el primer lote B1: 8 mazos temáticos de 25 palabras; el vocabulario B1 ya tiene 16 mazos, 400 palabras, y el B2 otros 16) completados; el resto de módulos viene después.

## Demo

https://jorgeasen.github.io/MrtIAcher/

## Capturas

<p>
  <img src="docs/screenshots/home.png" width="260" alt="Inicio en el móvil: cabecera azul con el saludo, la tarjeta «Para hoy» y las cinco destrezas, cada una con su barra de nota">
  <img src="docs/screenshots/practice.png" width="260" alt="Practicar en el móvil: las cinco destrezas, cada una en su color, con una línea que dice qué se practica">
  <img src="docs/screenshots/reading-task.png" width="260" alt="Una tarea de reading en el móvil: cabecera con la franja de lectura, el título y el tipo de tarea, y el texto del artículo">
</p>

## Stack

React 19, TypeScript (strict), Vite, Tailwind CSS, React Router, Dexie/IndexedDB, i18next, vite-plugin-pwa, Vitest + Testing Library, Playwright, ESLint, Prettier, pnpm, GitHub Actions/Pages.

## Desarrollo

Requiere Node 24 o superior y pnpm.

```sh
pnpm install
pnpm dev        # servidor de desarrollo
pnpm test      # tests unitarios
pnpm validate:content   # valida content/ (exam-specs, rúbricas, tareas y mazos de vocabulario)
pnpm exec playwright install chromium   # solo la primera vez
pnpm e2e       # tests extremo a extremo
pnpm build     # compilación de producción
pnpm preview   # sirve la compilación
```

## Documentación

Documento de diseño: [docs/superpowers/specs/2026-12-01-mrtiacher-design.md](docs/superpowers/specs/2026-12-01-mrtiacher-design.md)

## Credits

- Voces sintéticas generadas con [Piper](https://github.com/rhasspy/piper) a partir de los modelos entrenados con VCTK ([CC BY 4.0](https://datashare.ed.ac.uk/handle/10283/3443), Univ. de Edimburgo) y LibriTTS-R ([CC BY 4.0](https://www.openslr.org/141/)). Detalles en [docs/content/voices.md](docs/content/voices.md).
- Datos de nivel de vocabulario: [CEFR-J Vocabulary Profile](https://github.com/openlanguageprofiles/olp-en-cefrj) (Tono Lab, TUFS; uso comercial permitido citando la fuente). Detalles en [docs/content/level-check.md](docs/content/level-check.md).
- Tipografías [Young Serif](https://fontsource.org/fonts/young-serif), [Archivo](https://fontsource.org/fonts/archivo) y [Archivo Narrow](https://fontsource.org/fonts/archivo-narrow) ([SIL Open Font License 1.1](https://openfontlicense.org)), servidas desde la propia app con los paquetes de Fontsource.

## Licencia

[MIT](LICENSE)

## Arquitectura y tecnologías

### Lenguajes

TypeScript ~99 % · CSS ~0,6 % · JavaScript ~0,4 % · HTML <0,1 % (según GitHub).

### Stack

| Capa                        | Tecnología                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------ |
| Runtime y build             | Node ≥ 24 · pnpm 12 · Vite 8 (Rolldown) · TypeScript 6 (`strict`)                                |
| UI                          | React 19.3 · React Router 8 (`HashRouter`) · Tailwind CSS 4.3 · tipografías Fontsource           |
| Idiomas                     | i18next 27 + react-i18next 18 (interfaz en `en` y `es`)                                          |
| Contenido                   | JSON en `content/` validado con Zod 4 · índice virtual `virtual:content-index` generado en build |
| Persistencia                | IndexedDB con Dexie 4.4 (repositorios con implementación en memoria para tests)                  |
| Vocabulario                 | ts-fsrs 6.0.0 (repetición espaciada FSRS)                                                        |
| Voz                         | `MediaRecorder` + `getUserMedia` (grabación) · Web Speech API (transcripción opcional)           |
| PWA / offline               | vite-plugin-pwa 2 + Workbox (precaché del app shell y caché `CacheFirst` del audio)              |
| Generación de audio (local) | Piper + ffmpeg mediante scripts `tsx` (no se ejecuta en CI)                                      |
| Despliegue                  | GitHub Pages (workflow `deploy.yml`)                                                             |

### Arquitectura

```mermaid
flowchart LR
    C[content/*.json] -- build: índice + chunks perezosos --> CP[src/content<br/>catálogo + Zod]
    subgraph PWA[Navegador · PWA offline]
        F[src/features<br/>pantallas] --> CP
        F --> D[src/domain<br/>lógica pura]
        F -- useRepositories --> R[src/data<br/>interfaces]
        R --> DX[(Dexie / IndexedDB)]
        F --> S[src/speech<br/>grabación y transcripción]
        F --> P[src/prompts<br/>paquetes para Claude]
    end
    P -. copiar / pegar .-> CL[claude.ai]
```

Aplicación 100 % en el cliente, sin backend ni llamadas a IA en tiempo de ejecución. Se organiza en capas: las
pantallas de `src/features` (una carpeta por módulo) y los componentes de `src/ui` consumen la lógica pura de
`src/domain` (puntuación, calendario, progreso, vocabulario, fusión de copias de seguridad) y acceden a los datos
solo a través de `useRepositories()`; ESLint prohíbe importar Dexie desde la UI. Cada repositorio de `src/data` tiene
dos implementaciones, `memory/` y `dexie/`, verificadas con el mismo test de contrato, y el esquema de IndexedDB se
versiona con migraciones. El contenido de examen vive como JSON fuera de `src/`: en el build se genera un índice
ligero para las listas y el cuerpo de cada tarea o mazo se carga bajo demanda; el audio de listening se sirve desde
`public/content-audio/` y queda cacheado para uso sin conexión. La corrección de writing y speaking se hace fuera de
la app: `src/prompts` prepara el texto que el usuario pega en claude.ai y la nota devuelta se vuelve a pegar.

### Estructura del repositorio

```
src/
  app/        # Arranque, layout, rutas y ajustes de la app
  features/   # Una carpeta por pantalla o módulo (reading, listening, writing, speaking, vocabulary, mock, progress…)
  domain/     # Tipos y lógica pura, sin React ni APIs del navegador
  content/    # Esquemas Zod y catálogo de contenido (sin contenido)
  data/       # Interfaces de repositorio e implementaciones memory/ y dexie/
  speech/     # Grabación y transcripción en el dispositivo
  prompts/    # Textos para la corrección externa con Claude
  i18n/       # Configuración de i18next y locales en/es
  ui/         # Componentes compartidos
  test/       # Setup, fakes y fixtures de los tests
content/      # Especificaciones de examen, rúbricas, tareas y mazos B1/B2 en JSON
public/       # Iconos y audio de listening (.opus)
scripts/      # Validación de contenido, generación de audio, comprobación de la build PWA
e2e/          # Tests de Playwright
docs/         # Diseño, planes, formato de examen y notas de contenido
```

### Calidad

- **Tests**: Vitest 5 + Testing Library (jsdom, `fake-indexeddb`) junto al código, con tests de contrato de
  repositorios y de migraciones de Dexie; Playwright 1.65 (Chromium) para extremo a extremo, incluido el modo offline.
- **Lint y formato**: ESLint 10 con typescript-eslint, reglas de hooks y restricciones de imports; Prettier 3.
- **CI (GitHub Actions)**: `ci.yml` ejecuta formato, lint, typecheck, validación de contenido (incluido el nivel
  CEFR de los textos), tests unitarios, build, comprobación de la PWA y e2e; `deploy.yml` publica en GitHub Pages al
  hacer push a `main`.
