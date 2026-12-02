import { describe, expect, it } from 'vitest';
import { exampleFor, wordPieces } from './wordPicking';

function pick(text: string, word: string, nth = 0): string | undefined {
  let start = -1;
  for (let i = 0; i <= nth; i++) start = text.indexOf(word, start + 1);
  if (start < 0) throw new Error(`no ${word}`);
  return exampleFor(text, start, word.length);
}

describe('wordPieces', () => {
  it('splits a text into words and the text between them, with offsets', () => {
    expect(wordPieces("I didn't rely on it.", 10)).toEqual([
      { text: 'I', start: 10, isWord: true },
      { text: ' ', start: 11, isWord: false },
      { text: "didn't", start: 12, isWord: true },
      { text: ' ', start: 18, isWord: false },
      { text: 'rely', start: 19, isWord: true },
      { text: ' ', start: 23, isWord: false },
      { text: 'on', start: 24, isWord: true },
      { text: ' ', start: 26, isWord: false },
      { text: 'it', start: 27, isWord: true },
      { text: '.', start: 29, isWord: false },
    ]);
  });

  it('keeps curly apostrophes inside a word and does not take numbers', () => {
    expect(
      wordPieces('it’s 10 am')
        .filter((p) => p.isWord)
        .map((p) => p.text),
    ).toEqual(['it’s', 'am']);
  });
});

describe('exampleFor', () => {
  const text = 'We left early. Everyone relied on the old map! Did it work? Not really.';

  it('takes the sentence of the tapped word and blanks every whole-word occurrence of it', () => {
    expect(pick(text, 'relied')).toBe('Everyone ___ on the old map!');
    expect(pick('The map was old, but the Map was right; maps help.', 'Map')).toBe(
      'The ___ was old, but the ___ was right; maps help.',
    );
  });

  it('handles the first and the last sentence', () => {
    expect(pick(text, 'early')).toBe('We left ___.');
    expect(pick(text, 'really')).toBe('Not ___.');
  });

  it('does not end a sentence at Mr. or Dr. and keeps closing quotes', () => {
    expect(
      pick('I met Mr. Brown yesterday. He said "Rely on me." Then he left.', 'yesterday'),
    ).toBe('I met Mr. Brown ___.');
    expect(pick('I met Mr. Brown. He said "Rely on me." Then he left.', 'Rely')).toBe(
      'He said "___ on me."',
    );
  });

  it('does not end a sentence at etc., e.g., i.e. or vs., in any case', () => {
    expect(pick('Bring food, e.g. bread, fruit etc. and drink. Then go.', 'drink')).toBe(
      'Bring food, e.g. bread, fruit etc. and ___.',
    );
    expect(pick('One team vs. Another team, I.E. a match. Done.', 'match')).toBe(
      'One team vs. Another team, I.E. a ___.',
    );
  });

  it('breaks at new lines', () => {
    expect(pick('First line without stop\nsecond line here', 'second')).toBe('___ line here');
  });

  it('has no example when the sentence is only the tapped word', () => {
    expect(pick('Yes. I packed my bag.', 'Yes')).toBeUndefined();
  });
});
