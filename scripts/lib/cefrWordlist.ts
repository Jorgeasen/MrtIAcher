export const WORDLIST_LEVELS = ['A1', 'A2', 'B1', 'B2'] as const;
export type WordlistLevel = (typeof WORDLIST_LEVELS)[number];

/** Parses one CSV line (supports double-quoted fields). */
function parseLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      out.push(current);
      current = '';
    } else current += ch;
  }
  out.push(current);
  return out;
}

/**
 * CEFR-J Vocabulary Profile CSV -> space-separated words per level. Variants ("analyze/analyse")
 * and multiword entries are split into single words; a word keeps its lowest level.
 */
export function buildWordLevels(csv: string): Record<WordlistLevel, string> {
  const lowest = new Map<string, number>();
  for (const line of csv.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const [headword = '', , level = ''] = parseLine(line);
    const rank = WORDLIST_LEVELS.findIndex((l) => l === level);
    if (rank < 0) continue;
    for (const word of headword.toLowerCase().split(/[\s/]+/)) {
      if (!/^[a-z]+$/.test(word)) continue;
      lowest.set(word, Math.min(lowest.get(word) ?? rank, rank));
    }
  }
  const result: Record<WordlistLevel, string[]> = { A1: [], A2: [], B1: [], B2: [] };
  for (const [word, rank] of [...lowest].sort(([a], [b]) => a.localeCompare(b))) {
    result[WORDLIST_LEVELS[rank]].push(word);
  }
  return {
    A1: result.A1.join(' '),
    A2: result.A2.join(' '),
    B1: result.B1.join(' '),
    B2: result.B2.join(' '),
  };
}
