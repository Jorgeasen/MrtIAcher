import { describe, expect, it } from 'vitest';
import { deckFixture, wordAt } from '../test/fixtures/vocabulary/decks';
import catalogSource from './contentCatalog.ts?raw';
import {
  createLazyVocabulary,
  createVocabulary,
  defaultVocabulary,
  type DeckWord,
} from './vocabulary';

const path = (id: string, level = 'b1') => `/content/${level}/vocabulary/${id}.json`;
const files = () => ({ [path('b1-vocabulary-deck-0001')]: deckFixture() });

describe('createVocabulary', () => {
  it('lists the decks of a level without loading them', () => {
    const vocabulary = createVocabulary(files());
    expect(vocabulary.listDecks('B1')).toEqual([
      {
        id: 'b1-vocabulary-deck-0001',
        level: 'B1',
        topic: 'work',
        title: 'Work and jobs',
        wordCount: 2,
      },
    ]);
    expect(vocabulary.listDecks('B2')).toEqual([]);
    expect(vocabulary.peekDecks('B1')).toBeUndefined();
  });

  it('loads the decks of a level and caches them', async () => {
    const vocabulary = createVocabulary(files());
    const decks = await vocabulary.loadDecks('B1');
    expect(decks.map((d) => d.id)).toEqual(['b1-vocabulary-deck-0001']);
    expect(await vocabulary.loadDecks('B1')).toBe(decks);
    expect(vocabulary.peekDecks('B1')).toBe(decks);
    expect(await vocabulary.loadDecks('B2')).toEqual([]);
  });

  it('loads a level once, and again after a failure', async () => {
    let calls = 0;
    let fail = true;
    const vocabulary = createLazyVocabulary({
      index: createVocabulary(files()).listDecks('B1'),
      loaders: {
        [path('b1-vocabulary-deck-0001')]: () => {
          calls += 1;
          return fail
            ? Promise.reject(new Error('Failed to fetch'))
            : Promise.resolve(deckFixture());
        },
      },
    });
    expect(vocabulary.listDecks('B1')).toHaveLength(1);
    expect(calls).toBe(0);
    await expect(vocabulary.loadDecks('B1')).rejects.toThrow(/Failed to fetch/);
    fail = false;
    await Promise.all([vocabulary.loadDecks('B1'), vocabulary.loadDecks('B1')]);
    expect(calls).toBe(2);
  });

  it('finds a deck word from an inflected form', async () => {
    const { findDeckWord } = createVocabulary(files());
    expect((await findDeckWord('B1', 'relied'))?.id).toBe('b1-word-rely-verb');
    expect((await findDeckWord('B1', 'Companies'))?.id).toBe('b1-word-company-noun');
    expect((await findDeckWord('B1', 'rely'))?.id).toBe('b1-word-rely-verb');
  });

  it('returns undefined for a word that is not in the decks or in another level', async () => {
    const { findDeckWord } = createVocabulary(files());
    expect(await findDeckWord('B1', 'banana')).toBeUndefined();
    expect(await findDeckWord('B2', 'relied')).toBeUndefined();
  });

  it('prefers the exact word over a form that only matches by lemma', async () => {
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
    expect((await findDeckWord('B1', 'relied'))?.id).toBe('b1-word-relied-adj');
  });

  it('rejects an invalid deck, naming the file', async () => {
    const deck = deckFixture();
    wordAt(deck, 0).example = 'no gap';
    await expect(createVocabulary({ [path(deck.id)]: deck }).loadDecks('B1')).rejects.toThrow(
      /b1-vocabulary-deck-0001\.json/,
    );
  });

  it('rejects a deck whose id does not match the file name', async () => {
    const vocabulary = createVocabulary({ [path('b1-vocabulary-deck-0002')]: deckFixture() });
    await expect(vocabulary.loadDecks('B1')).rejects.toThrow(/must match the file name/);
  });

  it('rejects a word id used by two decks', async () => {
    const other = deckFixture({ id: 'b1-vocabulary-deck-0002' });
    const vocabulary = createVocabulary({ ...files(), [path(other.id)]: other });
    await expect(vocabulary.loadDecks('B1')).rejects.toThrow(
      /duplicate word id 'b1-word-rely-verb'/,
    );
  });
});

describe('findDeckWord (answer and accepted forms)', () => {
  const withForms = () => {
    const deck = deckFixture();
    deck.words.push(
      {
        id: 'b1-word-catch-verb',
        word: 'catch',
        partOfSpeech: 'verb',
        definition: 'd',
        translation: 't',
        example: 'I ___ the bus at eight.',
        answer: 'take',
        accepted: ['get', 'Catch up with', 'catches'],
      },
      {
        id: 'b1-word-curtain-noun',
        word: 'curtain',
        partOfSpeech: 'noun',
        definition: 'd',
        translation: 't',
        example: 'Close the ___, please.',
        answer: 'curtains',
      },
    );
    return createVocabulary({ [path(deck.id)]: deck });
  };

  it("findDeckWord ignores single common words that only match another card's accepted list", async () => {
    const { findDeckWord } = withForms();
    expect(await findDeckWord('B1', 'take')).toBeUndefined();
    expect(await findDeckWord('B1', 'Get')).toBeUndefined();
    // A multi-word variant or an inflection of the card's own word still counts.
    expect((await findDeckWord('B1', 'catch up with'))?.id).toBe('b1-word-catch-verb');
    expect((await findDeckWord('B1', 'catches'))?.id).toBe('b1-word-catch-verb');
    expect((await findDeckWord('B1', 'Curtains'))?.id).toBe('b1-word-curtain-noun');
  });
});

describe('B1 content decks', () => {
  it('B1 has 16 decks with distinct topics', async () => {
    expect(defaultVocabulary.listDecks('B1')).toHaveLength(16);
    const decks = await defaultVocabulary.loadDecks('B1');
    expect(decks).toHaveLength(16);
    expect(new Set(decks.map((d) => d.topic)).size).toBe(16);
    expect(defaultVocabulary.listDecks('B1').map((d) => d.wordCount)).toEqual(
      decks.map((d) => d.words.length),
    );
  });
});

describe('B2 content decks', () => {
  it('B2 has 16 decks with distinct topics', async () => {
    expect(defaultVocabulary.listDecks('B2')).toHaveLength(16);
    const decks = await defaultVocabulary.loadDecks('B2');
    expect(decks).toHaveLength(16);
    expect(new Set(decks.map((d) => d.topic)).size).toBe(16);
    expect(decks.every((d) => d.words.length === 25)).toBe(true);
    expect(defaultVocabulary.listDecks('B2').map((d) => d.wordCount)).toEqual(
      decks.map((d) => d.words.length),
    );
  });
});

describe('task catalog glob', () => {
  it('excludes content/<level>/vocabulary/ so decks are never read as tasks', () => {
    expect(catalogSource).toContain("'/content/*/*/*.json'");
    expect(catalogSource).toContain("'!/content/*/vocabulary/*.json'");
  });
});

describe('findDeckWord (spelling variants)', () => {
  const word = (id: string, w: string, answer: string, accepted: string[]): DeckWord => ({
    id,
    word: w,
    partOfSpeech: 'noun',
    definition: 'd',
    translation: 't',
    example: 'x ___ y',
    answer,
    accepted,
  });
  const vocabulary = () => {
    const deck = deckFixture();
    deck.words.push(
      word('b1-word-neighbourhood-noun', 'neighbourhood', 'neighbourhood', ['neighborhood']),
      word('b1-word-flavour-noun', 'flavour', 'flavour', ['flavor']),
      word('b1-word-second-hand-adjective', 'second-hand', 'second-hand', ['secondhand', 'used']),
      word('b1-word-checkout-noun', 'checkout', 'checkout', ['check-out', 'till']),
      word('b1-word-resume-noun', 'resume', 'resume', ['résumé']),
      word('b1-word-exchange-verb', 'exchange', 'exchange', ['change', 'swap']),
      word('b1-word-elderly-adjective', 'elderly', 'elderly', ['old']),
      word('b1-word-secondary-adjective', 'secondary', 'secondary', ['high']),
    );
    return createVocabulary({ [path(deck.id)]: deck });
  };

  it('recognises spelling variants of the card word (accents, hyphens, US/UK)', async () => {
    const { findDeckWord } = vocabulary();
    expect((await findDeckWord('B1', 'neighborhood'))?.id).toBe('b1-word-neighbourhood-noun');
    expect((await findDeckWord('B1', 'Flavor'))?.id).toBe('b1-word-flavour-noun');
    expect((await findDeckWord('B1', 'secondhand'))?.id).toBe('b1-word-second-hand-adjective');
    expect((await findDeckWord('B1', 'check-out'))?.id).toBe('b1-word-checkout-noun');
    expect((await findDeckWord('B1', 'résumé'))?.id).toBe('b1-word-resume-noun');
  });

  it('still ignores one-word synonyms, even close ones', async () => {
    const { findDeckWord } = vocabulary();
    for (const surface of ['used', 'till', 'change', 'swap', 'old', 'high']) {
      expect(await findDeckWord('B1', surface)).toBeUndefined();
    }
  });
});
