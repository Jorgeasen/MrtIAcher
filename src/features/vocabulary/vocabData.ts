import type { PartOfSpeech, VocabularyDeck } from '../../content/vocabularyDeck';
import type { VocabSettings } from '../../data/settings';
import type { OwnWord } from '../../data/vocab';
import type { Level } from '../../domain/types';
import type { SessionInput } from '../../domain/vocab/session';
import type { Rating, VocabCard } from '../../domain/vocab/types';

const GAP = '___';

/** i18n key of each rating's label. */
export const RATING_KEYS: Record<Rating, string> = {
  1: 'vocabulary.rating.again',
  2: 'vocabulary.rating.hard',
  3: 'vocabulary.rating.good',
  4: 'vocabulary.rating.easy',
};

/** A deck word or an own word, as the review cards show it. */
export interface VocabWord {
  id: string;
  source: 'deck' | 'own';
  word: string;
  partOfSpeech?: PartOfSpeech;
  definition?: string;
  translation: string;
  /** Sentence with `___` in place of the answer; own words may have none (no produce card). */
  example?: string;
  /** Accepted typed answers, the one to show first. */
  answers: string[];
}

/** Stored vocabulary data the screens work from. */
export interface VocabData {
  cards: VocabCard[];
  ownWords: OwnWord[];
  /** When the data was read (epoch ms): the "now" of the counts derived from it. */
  loadedAt: number;
}

/** The example with its gap (own words may have several) filled with the answer. */
export function fillGap(example: string, answer: string): string {
  return example.split(GAP).join(answer);
}

/** Own words of the level, oldest first. */
export function ownWordsOf(ownWords: readonly OwnWord[], level: Level): OwnWord[] {
  return ownWords.filter((w) => w.level === level);
}

export function wordIndex(
  decks: readonly VocabularyDeck[],
  ownWords: readonly OwnWord[],
): Map<string, VocabWord> {
  const index = new Map<string, VocabWord>();
  for (const deck of decks) {
    for (const w of deck.words) {
      index.set(w.id, {
        id: w.id,
        source: 'deck',
        word: w.word,
        partOfSpeech: w.partOfSpeech,
        definition: w.definition,
        translation: w.translation,
        example: w.example,
        answers: [w.answer, ...(w.accepted ?? [])],
      });
    }
  }
  for (const w of ownWords) {
    const answers = [...new Set([w.answer ?? w.word, w.word])];
    index.set(w.id, {
      id: w.id,
      source: 'own',
      word: w.word,
      ...(w.definition ? { definition: w.definition } : {}),
      translation: w.translation,
      ...(w.example ? { example: w.example } : {}),
      answers,
    });
  }
  return index;
}

/** Topic ids chosen for the level; undefined until the learner chooses them the first time. */
export function activeTopicsOf(vocab: VocabSettings, level: Level): string[] | undefined {
  return vocab.activeTopics[level];
}

/** Input of `buildSession` for the level: active deck words, own words of the level, settings. */
export function sessionInputFor(
  data: Pick<VocabData, 'cards' | 'ownWords'>,
  decks: readonly VocabularyDeck[],
  vocab: VocabSettings,
  level: Level,
  now: number,
): SessionInput {
  const own = ownWordsOf(data.ownWords, level);
  const active = new Set(activeTopicsOf(vocab, level) ?? []);
  return {
    cards: data.cards,
    activeDeckWordIds: decks
      .filter((d) => active.has(d.topic))
      .flatMap((d) => d.words.map((w) => w.id)),
    validWordIds: new Set([
      ...decks.flatMap((d) => d.words.map((w) => w.id)),
      ...own.map((w) => w.id),
    ]),
    noProduceWordIds: new Set(own.filter((w) => !w.example).map((w) => w.id)),
    newPerDay: vocab.newPerDay,
    now,
  };
}

/** Deck words whose recognise card has graduated to review (FSRS state Review). */
export function learnedCount(deck: VocabularyDeck, cards: readonly VocabCard[]): number {
  const learned = new Set(
    cards.filter((c) => c.kind === 'recognise' && c.fsrs.state === 2).map((c) => c.wordId),
  );
  return deck.words.filter((w) => learned.has(w.id)).length;
}
