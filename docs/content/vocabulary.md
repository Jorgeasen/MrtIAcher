# Mazos de vocabulario

## Ubicación y formato

- Un mazo por tema: `content/<level>/vocabulary/<level>-vocabulary-deck-NNNN.json` (p. ej. `content/b1/vocabulary/b1-vocabulary-deck-0001.json`); el nombre del archivo es el `id` del mazo.
- Campos del mazo: `id`, `level`, `topic` (clave estable que se guarda en los ajustes del usuario), `title`, `source`, `allowedWords?` y `words`.
- Cada palabra: `id`, `word`, `partOfSpeech`, `definition` (inglés), `translation` (español), `example` (con exactamente un `___`), `answer` (la forma que va en el hueco) y `accepted?` (otras respuestas válidas: variantes británicas/americanas y sinónimos exactos).
- El esquema (Zod) está en `src/content/vocabularyDeck.ts`; el cargador, en `src/content/vocabulary.ts`.

## Ids de palabra

- Forma: `<level>-word-<palabra>-<categoría>`, en minúsculas y con guiones en lugar de espacios: `b1-word-reliable-adj`, `b1-word-get-on-with-phrase`. Categorías: `noun`, `verb`, `adj`, `adv`, `phrase`, `other`.
- Son únicos en todo el repositorio (todos los mazos de todos los niveles).
- **Son permanentes.** Son claves en IndexedDB (tarjetas e historial del usuario): una vez publicado, un id no se renombra nunca. Si una palabra cambia de definición o de ejemplo, se edita conservando el id.
- Un segundo sentido de la misma palabra y categoría recibe un sufijo numérico en lugar de cambiar el id existente: `b1-word-bill-noun-2`.

## Nivel (CEFR-J)

`pnpm validate:content` comprueba que cada palabra del mazo (cada token de `word`, también en las frases) esté en el nivel del mazo o por debajo según el CEFR-J Vocabulary Profile (método y licencia: [level-check.md](level-check.md)). Una palabra que la lista no recoge o sitúa por encima del nivel solo se admite si se añade a `allowedWords` del mazo, con una justificación en el PR (p. ej. vocabulario de examen B1 que CEFR-J marca como B2). Los ejemplos y definiciones no se comprueban, pero deben ser de nivel B1 para un mazo B1.
