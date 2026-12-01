/** A mark on the 0-10 scale in the UI language (6.9 in English, 6,9 in Spanish). */
export function formatMark(language: string, mark: number): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(mark);
}
