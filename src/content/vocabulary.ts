import { lemmaCandidates } from '../domain/lemma';
import type { Level } from '../domain/types';
import { contentIndex } from './contentIndex';
import { vocabularyDeckSchema } from './vocabularyDeck';
import type { DeckWord, VocabularyDeck } from './vocabularyDeck';

export type { DeckWord, VocabularyDeck };

const PATH = /^\/content\/(b1|b2)\/vocabulary\/([^/]+)\.json$/;

/** What the index knows of a deck without loading it. */
export interface DeckSummary {
  id: string;
  level: Level;
  topic: string;
  title: string;
  wordCount: number;
}

export interface Vocabulary {
  /** From the index: never loads a deck body. */
  listDecks: (level: Level) => DeckSummary[];
  /**
   * Loads, validates (Zod) and caches every deck of the level. Rejects naming the file when one
   * cannot be loaded or is invalid (a later call tries again).
   */
  loadDecks: (level: Level) => Promise<VocabularyDeck[]>;
  /** The decks of the level if they are already loaded (no request); undefined otherwise. */
  peekDecks: (level: Level) => VocabularyDeck[] | undefined;
  /**
   * Palabra del mazo a la que corresponde una forma tocada en un ejercicio ("relied" → `rely`):
   * primero por `word` (forma exacta o lema) y después por `answer`/`accepted` (exactos, sin
   * distinguir mayúsculas), pero solo las variantes de varias palabras ("earns a living") o las
   * flexiones de la propia `word` ("curtains"): un sinónimo suelto ("take" en la tarjeta de
   * *catch*) no basta, porque llevaría palabras comunes a tarjetas que no son suyas.
   */
  findDeckWord: (level: Level, surface: string) => Promise<DeckWord | undefined>;
}

/** Validates a deck file against its path (the checks validate:content also runs). */
function parseDeck(path: string, data: unknown): VocabularyDeck {
  const match = PATH.exec(path);
  if (!match) throw new Error(`${path}: path — expected /content/<level>/vocabulary/<id>.json`);
  const parsed = vocabularyDeckSchema.safeParse(data);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(root)'} — ${i.message}`)
      .join('; ');
    throw new Error(`${path}: ${details}`);
  }
  const deck = parsed.data;
  const problems: string[] = [];
  if (deck.id !== match[2])
    problems.push(`id — '${deck.id}' must match the file name '${match[2]}'`);
  if (deck.level.toLowerCase() !== match[1]) {
    problems.push(`level — '${deck.level}' does not match the path`);
  }
  if (problems.length > 0) throw new Error(`${path}: ${problems.join('; ')}`);
  return deck;
}

/** Word ids are unique across decks (they are keys in IndexedDB). */
function checkWordIds(decks: readonly VocabularyDeck[]): void {
  const seen = new Map<string, string>();
  for (const deck of decks) {
    for (const word of deck.words) {
      const first = seen.get(word.id);
      if (first) {
        throw new Error(`${deck.id}: words — duplicate word id '${word.id}' (also in ${first})`);
      }
      seen.set(word.id, deck.id);
    }
  }
}

const deckPath = (deck: Pick<DeckSummary, 'id' | 'level'>): string =>
  `/content/${deck.level.toLowerCase()}/vocabulary/${deck.id}.json`;

/** Lower case, without accents, spaces or hyphens: "Second-hand" and "secondhand" compare equal. */
const squash = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\s-]/g, '');

/** Levenshtein distance (short words only). */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/** An inflection of `word` ("curtains" for curtain). */
const inflects = (form: string, word: string): boolean =>
  lemmaCandidates(form.toLowerCase()).includes(word.toLowerCase());

/**
 * A spelling of `target` rather than another word: equal once squashed ("check-out", "résumé"),
 * or, from 5 letters, at most 2 edits away with the same first letter ("neighborhood", "flavor").
 */
function spells(form: string, target: string): boolean {
  const a = squash(form);
  const b = squash(target);
  if (a === b) return true;
  return a.length >= 5 && b.length >= 5 && a[0] === b[0] && editDistance(a, b) <= 2;
}

/**
 * A variant of `answer`/`accepted` that may stand for the card on its own (see findDeckWord):
 * several words, an inflection of the card's word, or a spelling of its word or of its answer
 * (when the answer is itself the word or an inflection of it). A one-word synonym is not enough.
 */
function ownVariant(word: DeckWord, variant: string): boolean {
  if (/\s/.test(variant.trim())) return true;
  if (inflects(variant, word.word)) return true;
  const own = [word.word];
  if (
    word.answer !== word.word &&
    (inflects(word.answer, word.word) || spells(word.answer, word.word))
  ) {
    own.push(word.answer);
  }
  return own.some((target) => spells(variant, target));
}

export function matchDeckWord(words: readonly DeckWord[], surface: string): DeckWord | undefined {
  const form = surface.trim().toLowerCase();
  // Candidates come most specific first (the surface form itself, then base forms).
  for (const candidate of lemmaCandidates(form)) {
    const found = words.find((w) => w.word.toLowerCase() === candidate);
    if (found) return found;
  }
  return words.find((w) =>
    [w.answer, ...(w.accepted ?? [])].some(
      (variant) => squash(variant) === squash(form) && ownVariant(w, variant),
    ),
  );
}

export interface VocabularySource {
  index: readonly DeckSummary[];
  /** File path (`/content/b1/vocabulary/<id>.json`) → loader of its parsed JSON. */
  loaders: Record<string, () => Promise<unknown>>;
}

/** The decks: the index answers the lists; bodies load on demand, validated and cached. */
export function createLazyVocabulary({ index, loaders }: VocabularySource): Vocabulary {
  const pending = new Map<Level, Promise<VocabularyDeck[]>>();
  const loaded = new Map<Level, VocabularyDeck[]>();

  const listDecks = (level: Level): DeckSummary[] =>
    index.filter((d) => d.level === level).sort((a, b) => a.id.localeCompare(b.id));

  const loadDecks = (level: Level): Promise<VocabularyDeck[]> => {
    const cached = pending.get(level);
    if (cached) return cached;
    const promise = Promise.all(
      listDecks(level).map(async (summary) => {
        const path = deckPath(summary);
        const loader = loaders[path];
        if (!loader) throw new Error(`${path}: file not found`);
        return parseDeck(path, await loader());
      }),
    ).then((decks) => {
      checkWordIds(decks);
      loaded.set(level, decks);
      return decks;
    });
    pending.set(level, promise);
    // A failed load is not cached: the next call (a retry) asks again.
    promise.catch(() => pending.delete(level));
    return promise;
  };

  return {
    listDecks,
    loadDecks,
    peekDecks: (level) => loaded.get(level),
    findDeckWord: async (level, surface) =>
      matchDeckWord(
        (await loadDecks(level)).flatMap((d) => d.words),
        surface,
      ),
  };
}

const field = (data: unknown, key: string): unknown =>
  typeof data === 'object' && data !== null ? (data as Record<string, unknown>)[key] : undefined;

/**
 * Test-only: decks over in-memory fixture files (the app uses `createLazyVocabulary` with the
 * index validated at build time): `files` maps a path
 * (`/content/b1/vocabulary/b1-vocabulary-deck-0001.json`) to its parsed JSON. The index comes from
 * the path and the raw fields; each deck is validated when its level is loaded, as in the app.
 */
export function createVocabulary(files: Record<string, unknown>): Vocabulary {
  const index: DeckSummary[] = Object.keys(files)
    .sort()
    .map((path) => {
      const match = PATH.exec(path);
      if (!match) throw new Error(`${path}: path — expected /content/<level>/vocabulary/<id>.json`);
      const data = files[path];
      const words = field(data, 'words');
      const text = (key: string) => {
        const value = field(data, key);
        return typeof value === 'string' ? value : '';
      };
      return {
        id: match[2] ?? '',
        level: (match[1] ?? '').toUpperCase() as Level,
        topic: text('topic'),
        title: text('title'),
        wordCount: Array.isArray(words) ? words.length : 0,
      };
    });
  const loaders = Object.fromEntries(
    Object.entries(files).map(([path, data]) => [path, () => Promise.resolve(data)]),
  );
  return createLazyVocabulary({ index, loaders });
}

export const defaultVocabulary: Vocabulary = createLazyVocabulary({
  index: contentIndex.decks,
  // Lazy: one chunk per deck file, fetched when a level's decks are needed (precached for offline).
  loaders: import.meta.glob('/content/*/vocabulary/*.json', { import: 'default' }),
});
