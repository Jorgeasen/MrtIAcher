// Free, offline level heuristic (no Python, no network): share of words above the target level
// according to the CEFR-J Vocabulary Profile v1.5, plus average sentence length. See
// docs/content/level-check.md. It flags obviously over-hard text; it does not certify a level.
import wordlist from '../data/cefrj-wordlist.json' with { type: 'json' };
import supplement from '../data/cefr-supplement.json' with { type: 'json' };
import type { Level } from '../../src/domain/types.ts';
import { WORDLIST_LEVELS } from './cefrWordlist.ts';
import {
  baseForm,
  joinTurns,
  lemmaCandidates,
  tokenize as baseTokenize,
} from '../../src/domain/lemma.ts';
import type { Tokens } from '../../src/domain/lemma.ts';

// Rank of every known word: 0=A1 ... 3=B2. Words absent from the list are C1+ (or names).
const rankOf = new Map<string, number>();
WORDLIST_LEVELS.forEach((level, rank) => {
  for (const word of wordlist[level].split(' ')) rankOf.set(word, rank);
});

// Repo-level supplement (scripts/data/cefr-supplement.json): modern everyday words treated as B1.
for (const word of Object.keys(supplement.words)) {
  rankOf.set(word, Math.min(rankOf.get(word) ?? Infinity, 2));
}

// Common A1 words the CEFR-J list stores in a form the tokenizer does not produce.
for (const word of ["o'clock"]) rankOf.set(word, 0);

export interface CheckOptions {
  /** Names (characters, places) the task uses; never counted as above-level. */
  properNouns?: readonly string[];
  /** Words the task needs that the list lacks; never counted as above-level. */
  allowedWords?: readonly string[];
}

// Re-exported: callers keep importing the text helpers from here.
export { joinTurns, lemmaCandidates };

/** `tokenize` from the domain, with the CEFR-J list deciding which capitalised words are names. */
export const tokenize = (text: string, options: CheckOptions = {}): Tokens =>
  baseTokenize(text, {
    properNouns: options.properNouns,
    isKnown: (w) => wordRank(w) !== Infinity,
  });

/** Highest word rank (0=A1 ... 3=B2) allowed at each level. */
export const LEVEL_RANK: Record<Level, number> = { B1: 2, B2: 3 };

const LIMITS: Record<Level, { maxAboveRatio: number; maxAvgSentence: number; rank: number }> = {
  B1: { maxAboveRatio: 0.08, maxAvgSentence: 22, rank: LEVEL_RANK.B1 },
  B2: { maxAboveRatio: 0.08, maxAvgSentence: 28, rank: LEVEL_RANK.B2 },
};

export function wordRank(word: string): number {
  let best = Infinity;
  for (const candidate of lemmaCandidates(word)) {
    best = Math.min(best, rankOf.get(candidate) ?? Infinity);
  }
  return best;
}

export function checkCefrLevel(
  text: string,
  level: Level,
  options: CheckOptions = {},
): { ok: boolean; details: string } {
  const { words, sentences } = tokenize(text, options);
  if (words.length === 0) return { ok: true, details: 'no words to check' };
  const limit = LIMITS[level];
  const allowed = new Set((options.allowedWords ?? []).map(baseForm));
  const above = words.filter((w) => !allowed.has(w) && wordRank(w) > limit.rank);
  const ratio = above.length / words.length;
  const avg = words.length / Math.max(sentences, 1);
  const problems: string[] = [];
  if (ratio > limit.maxAboveRatio) {
    const sample = [...new Set(above)].slice(0, 8).join(', ');
    problems.push(
      `${(ratio * 100).toFixed(1)}% above-level words (max ${limit.maxAboveRatio * 100}%): ${sample}`,
    );
  }
  if (avg > limit.maxAvgSentence) {
    problems.push(`average sentence length ${avg.toFixed(1)} words (max ${limit.maxAvgSentence})`);
  }
  const summary = `${words.length} words, ${(ratio * 100).toFixed(1)}% above ${level}, avg sentence ${avg.toFixed(1)}`;
  return problems.length
    ? { ok: false, details: problems.join('; ') }
    : { ok: true, details: summary };
}
