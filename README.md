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
