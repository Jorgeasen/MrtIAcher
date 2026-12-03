# Voces de audio (Piper) y licencias

El audio de los ejercicios de listening se genera en local con [Piper](https://github.com/rhasspy/piper) (licencia MIT) y se publica como `public/content-audio/<nivel>/<id>.opus`. Las voces se descargan con `pnpm setup:piper` a `tools/piper/voices/` (carpeta fuera de git), con SHA-256 fijado en `scripts/setup-piper.ts`.

Solo se usan voces entrenadas con datos cuya licencia permite distribuir el audio generado y a las que se puede atribuir la autoría (CC BY 4.0). Revisado el 2026-12-01 en las fichas `MODEL_CARD` de [`rhasspy/piper-voices`](https://huggingface.co/rhasspy/piper-voices).

## Voces elegidas

| Modelo                    | Acento    | Conjunto de datos                                                                          | Licencia  | Hablantes |
| ------------------------- | --------- | ------------------------------------------------------------------------------------------ | --------- | --------- |
| `en_GB-vctk-medium`       | Británico | CSTR VCTK Corpus 0.92 (Univ. de Edimburgo), <https://datashare.ed.ac.uk/handle/10283/3443> | CC BY 4.0 | 109       |
| `en_US-libritts_r-medium` | Americano | LibriTTS-R, <https://www.openslr.org/141/>                                                 | CC BY 4.0 | 904       |

- Modelo VCTK: <https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/en/en_GB/vctk/medium>. Se fija la etiqueta `v1.0.0` porque la revisión actual usa el formato de fonemas de Piper 1.5, que el binario de Windows disponible (2023.11.14-2, Piper 1.2) no lee. El conjunto de datos y la licencia son los mismos.
- Modelo LibriTTS-R: <https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/libritts_r/medium>.

### Cómo se nombra una voz en un guion

En el campo `voice` de cada turno: `<modelo>:<hablante>`, por ejemplo `en_GB-vctk-medium:p239` o `en_US-libritts_r-medium:3922`. Los modelos son multihablante, por lo que el hablante es obligatorio (los identificadores válidos están en `speaker_id_map` del `.onnx.json`).

## Voces rechazadas

| Modelo                          | Motivo                                                                      |
| ------------------------------- | --------------------------------------------------------------------------- |
| `en_US-lessac-*`                | Datos Blizzard 2013 con licencia propia, no equivalente a CC BY             |
| `en_GB-northern_english_male-*` | CC BY-SA 4.0 (compartir igual): complicaría la licencia del audio publicado |
| `en_GB-cori-*`                  | CC BY 4.0, pero exige Piper 1.5 o superior                                  |
| `en_GB-alba-*`                  | Licencia correcta (CC BY 4.0), pero acento escocés; no es necesaria         |

## Atribución obligatoria (CC BY 4.0)

> Synthetic voices generated with [Piper](https://github.com/rhasspy/piper) using models trained on the CSTR VCTK Corpus (Yamagishi, Veaux & MacDonald, University of Edinburgh, CC BY 4.0, <https://datashare.ed.ac.uk/handle/10283/3443>) and LibriTTS-R (Koizumi et al., CC BY 4.0, <https://www.openslr.org/141/>).

La atribución aparece en: este documento, la sección «Credits» del `README.md` y la sección «Credits/Créditos» de la página de Ajustes de la aplicación. No se indica que los autores respalden el proyecto. Las modificaciones (síntesis y compresión a Opus) están descritas en este documento.

### Hablantes usados en las tareas B1

| Tarea                                   | Hablantes (`modelo:hablante`)                                                                                                                                   |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `b1-listening-matching-0001`            | `en_GB-vctk-medium:p226`, `en_GB-vctk-medium:p239`                                                                                                              |
| `b1-listening-matching-0002`            | `en_US-libritts_r-medium:101`, `en_US-libritts_r-medium:337`                                                                                                    |
| `b1-listening-matching-0003`            | `en_GB-vctk-medium:p228`, `en_US-libritts_r-medium:439`                                                                                                         |
| `b1-listening-matching-0004`            | `en_GB-vctk-medium:p243`                                                                                                                                        |
| `b1-listening-sentence-completion-0001` | `en_US-libritts_r-medium:278`                                                                                                                                   |
| `b1-listening-sentence-completion-0002` | `en_GB-vctk-medium:p225`, `en_US-libritts_r-medium:329`                                                                                                         |
| `b1-listening-matching-0005`            | `en_GB-vctk-medium:p240`, `en_GB-vctk-medium:p287`                                                                                                              |
| `b1-listening-matching-0006`            | `en_GB-vctk-medium:p326`                                                                                                                                        |
| `b1-listening-matching-0007`            | `en_GB-vctk-medium:p233`, `en_GB-vctk-medium:p245`, `en_GB-vctk-medium:p297`, `en_GB-vctk-medium:p335`, `en_GB-vctk-medium:p376`, `en_US-libritts_r-medium:439` |
| `b1-listening-matching-0008`            | `en_GB-vctk-medium:p266`, `en_GB-vctk-medium:p360`                                                                                                              |
| `b1-listening-matching-0009`            | `en_GB-vctk-medium:p250`, `en_US-libritts_r-medium:329`                                                                                                         |
| `b1-listening-matching-0010`            | `en_GB-vctk-medium:p240`, `en_GB-vctk-medium:p254`, `en_GB-vctk-medium:p298`, `en_GB-vctk-medium:p314`, `en_GB-vctk-medium:p360`, `en_US-libritts_r-medium:278` |
| `b1-listening-matching-0011`            | `en_GB-vctk-medium:p229`, `en_GB-vctk-medium:p347`                                                                                                              |
| `b1-listening-matching-0012`            | `en_GB-vctk-medium:p258`                                                                                                                                        |
| `b1-listening-matching-0013`            | `en_GB-vctk-medium:p236`                                                                                                                                        |
| `b1-listening-matching-0014`            | `en_GB-vctk-medium:p231`, `en_GB-vctk-medium:p374`                                                                                                              |
| `b1-listening-matching-0015`            | `en_GB-vctk-medium:p244`, `en_GB-vctk-medium:p278`                                                                                                              |
| `b1-listening-matching-0016`            | `en_GB-vctk-medium:p294`, `en_GB-vctk-medium:p345`                                                                                                              |
| `b1-listening-sentence-completion-0003` | `en_GB-vctk-medium:p244`, `en_GB-vctk-medium:p254`                                                                                                              |
| `b1-listening-sentence-completion-0004` | `en_GB-vctk-medium:p270`                                                                                                                                        |
| `b1-listening-sentence-completion-0005` | `en_GB-vctk-medium:p243`                                                                                                                                        |
| `b1-listening-sentence-completion-0006` | `en_GB-vctk-medium:p232`, `en_GB-vctk-medium:p248`                                                                                                              |
| `b1-listening-sentence-completion-0007` | `en_GB-vctk-medium:p266`                                                                                                                                        |
| `b1-listening-sentence-completion-0008` | `en_GB-vctk-medium:p236`, `en_GB-vctk-medium:p298`                                                                                                              |

Acentos de VCTK en el segundo lote (según la ficha de hablantes del corpus): australiano (p326, p374), neozelandés (p335), sudafricano (p314, p347), irlandés (p245, p266, p298), indio (p248, p376) y estadounidense (p294, p297, p345, p360), además del inglés de Inglaterra.

## Herramientas

- Piper para Windows 2023.11.14-2 (MIT). Incluye espeak-ng (GPL) como herramienta local; no se distribuye con el repositorio ni afecta al audio generado.
- ffmpeg 9.1 «essentials» de gyan.dev (build GPL) en `tools/ffmpeg/`; solo se usa para codificar a Opus mono (~24 kbps). Tampoco se distribuye.
- Velocidad del habla: la tabla `LENGTH_SCALE` de `scripts/lib/audioPlan.ts` fija el `--length_scale` de Piper por nivel y modelo (B1: VCTK 1.9, LibriTTS-R 1.6; B2, valores iniciales: VCTK 1.6, LibriTTS-R 1.35; más alto = más lento) para que el audio B1 quede en unas 140-165 palabras por minuto y el B2 en unas 160-180; un modelo sin entrada usa su valor por defecto. El valor forma parte del `scriptHash`, así que tras cambiarla basta `pnpm generate:audio` para regenerar las tareas afectadas (la pausa `--silence` no entra en el hash porque es una opción de la línea de órdenes).
- Flujo: `pnpm setup:piper` (una vez) y `pnpm generate:audio [--force]`; ver `CLAUDE.md`.
