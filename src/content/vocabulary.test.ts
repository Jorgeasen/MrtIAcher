import { describe, expect, it } from 'vitest';
import { deckFixture, wordAt } from '../test/fixtures/vocabulary/decks';
import catalogSource from './contentCatalog.ts?raw';
import { createVocabulary, getDecks } from './vocabulary';

const path = (id: string, level = 'b1') => `/content/${level}/vocabulary/${id}.json`;
const files = () => ({ [path('b1-vocabulary-deck-0001')]: deckFixture() });

describe('createVocabulary', () => {
  it('lists the decks of a level', () => {
    const vocabulary = createVocabulary(files());
    expect(vocabulary.getDecks('B1').map((d) => d.id)).toEqual(['b1-vocabulary-deck-0001']);
    expect(vocabulary.getDecks('B2')).toEqual([]);
  });

  it('finds a deck word from an inflected form', () => {
    const { findDeckWord } = createVocabulary(files());
    expect(findDeckWord('B1', 'relied')?.id).toBe('b1-word-rely-verb');
    expect(findDeckWord('B1', 'Companies')?.id).toBe('b1-word-company-noun');
    expect(findDeckWord('B1', 'rely')?.id).toBe('b1-word-rely-verb');
  });

  it('returns undefined for a word that is not in the decks or in another level', () => {
    const { findDeckWord } = createVocabulary(files());
    expect(findDeckWord('B1', 'banana')).toBeUndefined();
    expect(findDeckWord('B2', 'relied')).toBeUndefined();
  });

  it('prefers the exact word over a form that only matches by lemma', () => {
    const deck = deckFixture();
    deck.words.push({
      id: 'b1-word-relied-adj',
      word: 'relied',
      partOfSpeech: 'adjective',
      definition: 'd',
      translation: 't',
      example: 'x ___ y',
      answer: 'relied',
    });
    const { findDeckWord } = createVocabulary({ [path(deck.id)]: deck });
    expect(findDeckWord('B1', 'relied')?.id).toBe('b1-word-relied-adj');
  });

  it('rejects an invalid deck, naming the file', () => {
    const deck = deckFixture();
    wordAt(deck, 0).example = 'no gap';
    expect(() => createVocabulary({ [path(deck.id)]: deck })).toThrow(
      /b1-vocabulary-deck-0001\.json/,
    );
  });

  it('rejects a deck whose id does not match the file name', () => {
    expect(() => createVocabulary({ [path('b1-vocabulary-deck-0002')]: deckFixture() })).toThrow(
      /must match the file name/,
    );
  });

  it('rejects a word id used by two decks', () => {
    const other = deckFixture({ id: 'b1-vocabulary-deck-0002' });
    expect(() => createVocabulary({ ...files(), [path(other.id)]: other })).toThrow(
      /duplicate word id 'b1-word-rely-verb'/,
    );
  });
});

describe('findDeckWord (answer and accepted forms)', () => {
  const withForms = () => {
    const deck = deckFixture();
    deck.words.push({
      id: 'b1-word-reliable-adjective',
      word: 'reliable',
      partOfSpeech: 'adjective',
      definition: 'd',
      translation: 't',
      example: 'He is very ___.',
      answer: 'dependable',
      accepted: ['Trustworthy'],
    });
    return createVocabulary({ [path(deck.id)]: deck });
  };

  it('matches the answer form of a word', () => {
    expect(withForms().findDeckWord('B1', 'Dependable')?.id).toBe('b1-word-reliable-adjective');
  });

  it('matches an accepted form, ignoring case', () => {
    expect(withForms().findDeckWord('B1', 'trustworthy')?.id).toBe('b1-word-reliable-adjective');
  });
});

describe('B1 content decks', () => {
  it('B1 has 16 decks with distinct topics', () => {
    const decks = getDecks('B1');
    expect(decks).toHaveLength(16);
    expect(new Set(decks.map((d) => d.topic)).size).toBe(16);
  });
});

describe('task catalog glob', () => {
  it('excludes content/<level>/vocabulary/ so decks are never read as tasks', () => {
    expect(catalogSource).toContain("'/content/*/*/*.json'");
    expect(catalogSource).toContain("'!/content/*/vocabulary/*.json'");
  });
});
