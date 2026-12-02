import { describe, expect, it } from 'vitest';
import { deckFixture, wordAt } from '../test/fixtures/vocabulary/decks';
import { vocabularyDeckSchema } from './vocabularyDeck';

function messages(input: unknown): string {
  const result = vocabularyDeckSchema.safeParse(input);
  return result.success
    ? ''
    : result.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('\n');
}

describe('vocabularyDeckSchema', () => {
  it('accepts a valid deck', () => {
    expect(messages(deckFixture())).toBe('');
  });

  it('rejects an example with no gap', () => {
    const deck = deckFixture();
    wordAt(deck, 0).example = 'She is reliable.';
    expect(messages(deck)).toContain('words.0.example must contain exactly one');
  });

  it('rejects an example with two gaps', () => {
    const deck = deckFixture();
    wordAt(deck, 0).example = '___ and ___.';
    expect(messages(deck)).toContain('words.0.example must contain exactly one');
  });

  it.each(['b1-word-bill-noun-2', 'b1-word-get-on-with-phrase-2', 'b1-word-bill-noun-12'])(
    'accepts the word id %s (numeric suffix for a second sense)',
    (id) => {
      const deck = deckFixture();
      wordAt(deck, 0).id = id;
      expect(messages(deck)).toBe('');
    },
  );

  it.each([
    'reliable-adj',
    'b1-word-Reliable-adj',
    'b1-word-reliable',
    'b2-word-reliable-adj',
    'b1-word-bill-2',
    'b1-word-bill-noun-',
    'b1-word-bill-noun-2a',
  ])('rejects the word id %s', (id) => {
    const deck = deckFixture();
    wordAt(deck, 0).id = id;
    expect(messages(deck)).toContain('words.0.id');
  });

  it('rejects an empty answer', () => {
    const deck = deckFixture();
    wordAt(deck, 0).answer = '';
    expect(messages(deck)).toContain('words.0.answer');
  });

  it('rejects duplicate word ids inside a deck', () => {
    const deck = deckFixture();
    wordAt(deck, 1).id = wordAt(deck, 0).id;
    expect(messages(deck)).toContain('duplicate word id');
  });

  it('rejects a deck id that is not <level>-vocabulary-deck-NNNN', () => {
    const deck = deckFixture();
    deck.id = 'b1-vocabulary-work';
    expect(messages(deck)).toContain('id');
  });
});
