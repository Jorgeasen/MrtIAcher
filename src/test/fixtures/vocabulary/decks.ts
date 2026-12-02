import type { DeckWord, VocabularyDeck } from '../../../content/vocabularyDeck';

/** A valid B1 deck (fresh copy each call, so tests can mutate it). */
export function deckFixture(overrides: Partial<VocabularyDeck> = {}): VocabularyDeck {
  return {
    id: 'b1-vocabulary-deck-0001',
    level: 'B1',
    topic: 'work',
    title: 'Work and jobs',
    source: { origin: 'original', author: 'Test author' },
    words: [
      {
        id: 'b1-word-rely-verb',
        word: 'rely',
        partOfSpeech: 'verb',
        definition: 'to depend on someone or something',
        translation: 'confiar, depender',
        example: 'You can ___ on me.',
        answer: 'rely',
      },
      {
        id: 'b1-word-company-noun',
        word: 'company',
        partOfSpeech: 'noun',
        definition: 'a business that sells things or services',
        translation: 'empresa',
        example: 'She works for a large ___.',
        answer: 'company',
        accepted: ['firm'],
      },
    ],
    ...overrides,
  };
}

/** The word at `index` (fails the test when there is none). */
export function wordAt(deck: VocabularyDeck, index: number): DeckWord {
  const word = deck.words[index];
  if (!word) throw new Error(`no word at ${index}`);
  return word;
}

/** A second B1 deck with another topic and other word ids. */
export function travelDeckFixture(): VocabularyDeck {
  return deckFixture({
    id: 'b1-vocabulary-deck-0002',
    topic: 'travel',
    title: 'Travel and holidays',
    words: [
      {
        id: 'b1-word-luggage-noun',
        word: 'luggage',
        partOfSpeech: 'noun',
        definition: 'the bags you take on a journey',
        translation: 'equipaje',
        example: 'Our ___ was lost at the airport.',
        answer: 'luggage',
      },
    ],
  });
}
