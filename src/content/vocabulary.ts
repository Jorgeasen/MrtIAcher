import { lemmaCandidates } from '../domain/lemma';
import type { Level } from '../domain/types';
import { vocabularyDeckSchema } from './vocabularyDeck';
import type { DeckWord, VocabularyDeck } from './vocabularyDeck';

export type { DeckWord, VocabularyDeck };

const PATH = /^\/content\/(b1|b2)\/vocabulary\/([^/]+)\.json$/;

export interface Vocabulary {
  getDecks: (level: Level) => VocabularyDeck[];
  /**
   * Palabra del mazo a la que corresponde una forma tocada en un ejercicio ("relied" → `rely`):
   * primero por `word` (forma exacta o lema) y después por `answer`/`accepted` (exactos, sin
   * distinguir mayúsculas). Las frases flexionadas de varias palabras ("looking forward to") no
   * se reconocen: solo se compara una palabra suelta.
   */
  findDeckWord: (level: Level, surface: string) => DeckWord | undefined;
}

/** `files`: ruta (`/content/b1/vocabulary/b1-vocabulary-deck-0001.json`) → JSON ya parseado. */
export function createVocabulary(files: Record<string, unknown>): Vocabulary {
  const decks: VocabularyDeck[] = [];
  const wordPaths = new Map<string, string>();

  for (const path of Object.keys(files).sort()) {
    const match = PATH.exec(path);
    if (!match) {
      throw new Error(`${path}: path — expected /content/<level>/vocabulary/<id>.json`);
    }
    const parsed = vocabularyDeckSchema.safeParse(files[path]);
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
    if (deck.level.toLowerCase() !== match[1])
      problems.push(`level — '${deck.level}' does not match the path`);
    for (const word of deck.words) {
      const first = wordPaths.get(word.id);
      if (first) problems.push(`words — duplicate word id '${word.id}' (also in ${first})`);
      else wordPaths.set(word.id, path);
    }
    if (problems.length > 0) throw new Error(`${path}: ${problems.join('; ')}`);
    decks.push(deck);
  }

  const getDecks = (level: Level): VocabularyDeck[] => decks.filter((d) => d.level === level);

  const findDeckWord = (level: Level, surface: string): DeckWord | undefined => {
    const words = getDecks(level).flatMap((d) => d.words);
    const form = surface.trim().toLowerCase();
    // Candidates come most specific first (the surface form itself, then base forms).
    for (const candidate of lemmaCandidates(form)) {
      const found = words.find((w) => w.word.toLowerCase() === candidate);
      if (found) return found;
    }
    return words.find((w) =>
      [w.answer, ...(w.accepted ?? [])].some((variant) => variant.toLowerCase() === form),
    );
  };

  return { getDecks, findDeckWord };
}

export const defaultVocabulary: Vocabulary = createVocabulary(
  import.meta.glob('/content/*/vocabulary/*.json', { eager: true, import: 'default' }),
);

export const getDecks = (level: Level): VocabularyDeck[] => defaultVocabulary.getDecks(level);
export const findDeckWord = (level: Level, surface: string): DeckWord | undefined =>
  defaultVocabulary.findDeckWord(level, surface);
