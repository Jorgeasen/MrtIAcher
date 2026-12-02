import { describe, expect, it } from 'vitest';
import { lemmaCandidates, tokenize } from './lemma';

describe('lemmaCandidates', () => {
  it('keeps the word and adds possible base forms', () => {
    expect(lemmaCandidates('relied')).toEqual(expect.arrayContaining(['relied', 'rely']));
    expect(lemmaCandidates('companies')).toContain('company');
    expect(lemmaCandidates('went')).toContain('go');
    expect(lemmaCandidates('stopped')).toContain('stop');
  });
});

describe('tokenize', () => {
  it('lowercases words and counts sentences', () => {
    expect(tokenize('The cat sat. It was happy!')).toEqual({
      words: ['the', 'cat', 'sat', 'it', 'was', 'happy'],
      sentences: 2,
    });
  });

  it('drops capitalised words in mid-sentence as names', () => {
    expect(tokenize('We met Maria today.').words).toEqual(['we', 'met', 'today']);
  });

  it('drops a sentence-initial name only when the word is unknown to isKnown', () => {
    const text = 'Maria came. I saw Maria.';
    expect(tokenize(text, { isKnown: () => false }).words).toEqual(['came', 'i', 'saw']);
    expect(tokenize(text, { isKnown: () => true }).words).toEqual(['maria', 'came', 'i', 'saw']);
  });
});
