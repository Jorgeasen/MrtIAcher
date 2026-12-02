/** Palabras = fragmentos separados por espacios que contienen al menos una letra o cifra Unicode. */
export function countWords(text: string): number {
  return text.split(/\s+/u).filter((fragment) => /[\p{L}\p{N}]/u.test(fragment)).length;
}
