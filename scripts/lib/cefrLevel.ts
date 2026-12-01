// Free, offline level heuristic (no Python, no network): share of words above the target level
// according to the CEFR-J Vocabulary Profile v1.5, plus average sentence length. See
// docs/content/level-check.md. It flags obviously over-hard text; it does not certify a level.
import wordlist from '../data/cefrj-wordlist.json' with { type: 'json' };
import supplement from '../data/cefr-supplement.json' with { type: 'json' };
import type { Level } from '../../src/domain/types.ts';
import { WORDLIST_LEVELS } from './cefrWordlist.ts';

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

const IRREGULAR: Record<string, string> = {
  was: 'be',
  were: 'be',
  been: 'be',
  am: 'be',
  is: 'be',
  are: 'be',
  had: 'have',
  has: 'have',
  did: 'do',
  does: 'do',
  done: 'do',
  went: 'go',
  gone: 'go',
  saw: 'see',
  seen: 'see',
  took: 'take',
  taken: 'take',
  made: 'make',
  came: 'come',
  got: 'get',
  gave: 'give',
  given: 'give',
  ate: 'eat',
  eaten: 'eat',
  knew: 'know',
  known: 'know',
  thought: 'think',
  told: 'tell',
  found: 'find',
  left: 'leave',
  felt: 'feel',
  brought: 'bring',
  bought: 'buy',
  met: 'meet',
  ran: 'run',
  wrote: 'write',
  written: 'write',
  spoke: 'speak',
  spoken: 'speak',
  heard: 'hear',
  paid: 'pay',
  sold: 'sell',
  sent: 'send',
  stood: 'stand',
  understood: 'understand',
  began: 'begin',
  begun: 'begin',
  drove: 'drive',
  driven: 'drive',
  flew: 'fly',
  flown: 'fly',
  forgot: 'forget',
  forgotten: 'forget',
  kept: 'keep',
  lost: 'lose',
  read: 'read',
  sat: 'sit',
  slept: 'sleep',
  swam: 'swim',
  swum: 'swim',
  taught: 'teach',
  won: 'win',
  wore: 'wear',
  worn: 'wear',
  chose: 'choose',
  chosen: 'choose',
  fell: 'fall',
  fallen: 'fall',
  grew: 'grow',
  grown: 'grow',
  held: 'hold',
  built: 'build',
  caught: 'catch',
  drank: 'drink',
  drunk: 'drink',
  rode: 'ride',
  ridden: 'ride',
  sang: 'sing',
  sung: 'sing',
  spent: 'spend',
  woke: 'wake',
  woken: 'wake',
  // More irregular verbs (past simple / past participle -> base form), and fused forms.
  said: 'say',
  meant: 'mean',
  cannot: 'can',
  led: 'lead',
  lent: 'lend',
  laid: 'lay',
  lay: 'lie',
  lain: 'lie',
  bent: 'bend',
  burnt: 'burn',
  dealt: 'deal',
  dug: 'dig',
  drew: 'draw',
  drawn: 'draw',
  fed: 'feed',
  fought: 'fight',
  hung: 'hang',
  hid: 'hide',
  hidden: 'hide',
  shook: 'shake',
  shaken: 'shake',
  shone: 'shine',
  shot: 'shoot',
  sank: 'sink',
  sunk: 'sink',
  stole: 'steal',
  stolen: 'steal',
  threw: 'throw',
  thrown: 'throw',
  tore: 'tear',
  torn: 'tear',
  broke: 'break',
  broken: 'break',
  became: 'become',
  blew: 'blow',
  blown: 'blow',
  bit: 'bite',
  bitten: 'bite',
  rang: 'ring',
  rung: 'ring',
  rose: 'rise',
  risen: 'rise',
  swept: 'sweep',
  swore: 'swear',
  woven: 'weave',
  wept: 'weep',
  sought: 'seek',
  lit: 'light',
  forgave: 'forgive',
  forgiven: 'forgive',
  froze: 'freeze',
  frozen: 'freeze',
  overcame: 'overcome',
  withdrew: 'withdraw',
  undertook: 'undertake',
  mistook: 'mistake',
  men: 'man',
  women: 'woman',
  children: 'child',
  people: 'person',
  feet: 'foot',
  teeth: 'tooth',
  better: 'good',
  best: 'good',
  worse: 'bad',
  worst: 'bad',
  more: 'much',
  most: 'much',
  me: 'i',
  my: 'i',
  mine: 'i',
  myself: 'i',
  us: 'we',
  our: 'we',
  ours: 'we',
  him: 'he',
  his: 'he',
  her: 'she',
  them: 'they',
  their: 'they',
  theirs: 'they',
  your: 'you',
  yours: 'you',
};

/** Possible base forms of an inflected word (candidates, to be looked up in the list). */
export function lemmaCandidates(word: string): string[] {
  const out = [word];
  const irregular = IRREGULAR[word];
  if (irregular) out.push(irregular);
  const add = (stem: string) => {
    if (stem.length >= 2) out.push(stem);
  };
  if (word.endsWith('ies')) add(`${word.slice(0, -3)}y`);
  if (word.endsWith('ied')) add(`${word.slice(0, -3)}y`);
  if (word.endsWith('es')) add(word.slice(0, -2));
  if (word.endsWith('s')) add(word.slice(0, -1));
  for (const suffix of ['ed', 'ing']) {
    if (word.endsWith(suffix)) {
      const stem = word.slice(0, -suffix.length);
      add(stem);
      add(`${stem}e`);
      if (/([^aeiou])\1$/.test(stem)) add(stem.slice(0, -1));
    }
  }
  for (const suffix of ['er', 'est', 'ly', 'ness', 'ful', 'less']) {
    if (word.endsWith(suffix)) {
      const stem = word.slice(0, -suffix.length);
      add(stem);
      add(`${stem}e`);
      if (/([^aeiou])\1$/.test(stem)) add(stem.slice(0, -1));
      if (stem.endsWith('i')) add(`${stem.slice(0, -1)}y`);
    }
  }
  return out;
}

const CONTRACTIONS: Record<string, string> = { "can't": 'can', "won't": 'will', "shan't": 'shall' };

/** Joins separate texts (dialogue turns, paragraphs) so that each one is its own sentence. */
export const joinTurns = (texts: readonly string[]): string => texts.join('\n');

export interface Tokens {
  words: string[];
  sentences: number;
}

export interface CheckOptions {
  /** Names (characters, places) the task uses; never counted as above-level. */
  properNouns?: readonly string[];
  /** Words the task needs that the list lacks; never counted as above-level. */
  allowedWords?: readonly string[];
}

const baseForm = (token: string): string => {
  const word = token.toLowerCase();
  return CONTRACTIONS[word] ?? word.replace(/n't$/, '').replace(/'(s|re|ve|ll|d|m)$/, '');
};

/**
 * Lowercased words (no numbers or gap markers) and sentence count. Proper names are dropped: any
 * capitalised word in mid-sentence, and a capitalised sentence-initial word that is unknown to the
 * list only with positive evidence (it also appears capitalised mid-sentence in the text, or it is
 * in `options.properNouns`). Any other unknown sentence-initial word counts as above-level.
 */
export function tokenize(text: string, options: CheckOptions = {}): Tokens {
  const clean = text
    .replace(/\{\{gap:[^}]*\}\}/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr)\./g, '$1');
  // Sentence breaks: terminal punctuation or a newline (turns of a dialogue are joined by one).
  const sentences = clean.split(/[.!?]+(?:\s+|$)|\n+/).filter((s) => /\p{L}/u.test(s));
  const tokensOf = (sentence: string) => sentence.match(/\p{L}+(?:'\p{L}+)*/gu) ?? [];

  const names = new Set((options.properNouns ?? []).map(baseForm));
  for (const sentence of sentences) {
    tokensOf(sentence).forEach((token, index) => {
      if (index > 0 && /^\p{Lu}/u.test(token)) names.add(baseForm(token));
    });
  }

  const words: string[] = [];
  for (const sentence of sentences) {
    tokensOf(sentence).forEach((token, index) => {
      const word = baseForm(token);
      if (/^\p{Lu}/u.test(token) && token !== 'I') {
        if (index > 0) return; // capitalised mid-sentence: a name
        if (names.has(word) && wordRank(word) === Infinity) return;
      }
      if (word) words.push(word);
    });
  }
  return { words, sentences: sentences.length };
}

const LIMITS: Record<Level, { maxAboveRatio: number; maxAvgSentence: number; rank: number }> = {
  B1: { maxAboveRatio: 0.08, maxAvgSentence: 22, rank: 2 },
  B2: { maxAboveRatio: 0.08, maxAvgSentence: 28, rank: 3 },
};

function wordRank(word: string): number {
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
