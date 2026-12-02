# Comprobación de nivel del texto (`checkCefrLevel`)

`pnpm validate:content` rechaza (bloqueante) los textos de reading y los guiones de listening que sean demasiado difíciles para su nivel. Código: `scripts/lib/cefrLevel.ts`. Es una heurística sin coste, sin red y sin Python: señala el texto claramente por encima del nivel, pero no certifica que el texto sea del nivel.

## Método

1. **Vocabulario.** Cada palabra (en minúsculas, sin números, marcadores de hueco ni nombres propios a mitad de frase) se busca en el CEFR-J Vocabulary Profile v1.5 (A1 a B2), probando formas base (plurales, -ed, -ing, comparativos, adverbios en -ly, verbos irregulares y pronombres frecuentes). Una palabra por encima del nivel objetivo, o ausente de la lista (C1 o superior), cuenta como «above-level».
   **Formas irregulares.** La tabla `IRREGULAR` de `scripts/lib/cefrLevel.ts` asocia el pasado y el participio de los verbos irregulares frecuentes (`said`, `meant`, `went`, `bought`, `written`…) y formas fusionadas como `cannot` (→ `can`) con su forma base.
   **Nombres propios.** Una palabra con mayúscula a mitad de frase se ignora siempre. Una palabra con mayúscula al inicio de frase y desconocida para la lista (por ejemplo `Notwithstanding`) cuenta como above-level, salvo que haya evidencia de que es un nombre: aparece también con mayúscula a mitad de frase en el mismo texto, o figura en el campo opcional `properNouns` de la tarea (lista de nombres de personajes o lugares). Cada turno de un diálogo y cada párrafo se tratan como frases distintas.
   **Letras con tilde.** El tokenizador conserva las letras acentuadas dentro de la palabra (`café` es una palabra, no `caf`).
   **Palabras permitidas.** Dos mecanismos para vocabulario moderno o específico que la lista CEFR-J no recoge: (a) el campo opcional `allowedWords` de la tarea (lista de palabras que esa tarea necesita; nunca cuentan como above-level) y (b) el suplemento del repositorio `scripts/data/cefr-supplement.json`, con palabras cotidianas (`smartphone`, `app`, `wifi`, `podcast`, `laptop`, `online`, `email`…) que se tratan como B1; cada palabra lleva una breve justificación. Una palabra nueva se añade al suplemento solo si cualquier tarea B1 puede necesitarla.
2. **Texto comprobado.** Todo lo que el candidato lee u oye: los párrafos del texto o los turnos del guion, y además las opciones y enunciados de matching, los enunciados y opciones de multiple-choice y los enunciados de sentence-completion (cada enunciado u opción es su propia frase, unidos con `joinTurns`). Los candidatos de gapped-text no se comprueban.
3. **Legibilidad.** Longitud media de frase en palabras.
4. **Límites** (B1 / B2): máximo 8 % de palabras above-level en ambos niveles; longitud media de frase máxima 22 / 28 palabras.

Los mensajes de error indican el porcentaje y ejemplos de palabras, por ejemplo `text too hard for B1: 40.0% above-level words (max 8%): ramifications, ...`.

## Mazos de vocabulario

`pnpm validate:content` también comprueba que cada palabra de un mazo (`content/<level>/vocabulary/<id>.json`) esté en el nivel del mazo o por debajo según CEFR-J; las excepciones justificadas van en `allowedWords` del mazo. Los ids de palabra siguen la convención permanente `<level>-word-<palabra>-<categoría>` (p. ej. `b1-word-reliable-adj`, `b1-word-get-on-with-phrase`): son claves en IndexedDB, así que una vez publicados no se renombran nunca, y un segundo sentido de la misma palabra recibe el sufijo `-2` (p. ej. `b1-word-bill-noun-2`) en lugar de cambiar el id existente.

## Fuente de la lista y licencia

- **CEFR-J Vocabulary Profile, versión 1.5**, compilada por Yukio Tono (Tono Laboratory, Tokyo University of Foreign Studies). Distribuida por [Open Language Profiles](https://github.com/openlanguageprofiles/olp-en-cefrj) (fichero `cefrj-vocabulary-profile-1.5.csv`, commit `d4e45b75b38f27b30dfc5c44d8c571aec7e7092f`; SHA-256 `b0dd3c63...ae498`).
- Condiciones: «can be used for research and commercial purposes with no charge, provided that you cite the dataset properly». El copyright pertenece a Tono Laboratory, TUFS. Es compatible con la licencia MIT del repositorio con esta cita.
- Cita: The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. <http://www.cefr-j.org/download.html>.
- No se usa la lista Octanove C1/C2 (CC BY-SA 4.0), para no heredar la cláusula de compartir igual.

La lista procesada está en `scripts/data/cefrj-wordlist.json` (palabras sueltas por nivel, sin los demás campos del CSV). Se regenera con `pnpm exec tsx scripts/build-cefr-wordlist.ts`, que descarga el CSV con la suma de verificación fijada.

La atribución también aparece en la sección «Credits» del `README.md` y en la página de Ajustes de la aplicación.
