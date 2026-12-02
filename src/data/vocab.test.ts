import { describe, expect, it } from 'vitest';
import { newOwnWordId, sanitizeOwnWord, sanitizeReviewLog, sanitizeVocabCard } from './vocab';
import { makeCard, makeFsrs, makeLog, makeOwnWord } from './vocabRepository.contract';

describe('sanitizeVocabCard', () => {
  it('accepts a valid card and keeps optional fields', () => {
    const card = makeCard({
      id: 'a',
      introducedAt: 5,
      fsrs: makeFsrs({ lastReview: 4, state: 3, learningSteps: 2, elapsedDays: 1 }),
    });
    expect(sanitizeVocabCard(card)).toEqual(card);
  });

  it('drops unknown fields', () => {
    const card = makeCard({ id: 'a' });
    expect(sanitizeVocabCard({ ...card, extra: 1 })).toEqual(card);
  });

  it('rejects corrupt rows and non-finite FSRS numbers', () => {
    const base = makeCard({ id: 'a' });
    expect(sanitizeVocabCard(null)).toBeUndefined();
    expect(sanitizeVocabCard('x')).toBeUndefined();
    expect(sanitizeVocabCard({ ...base, id: 1 })).toBeUndefined();
    expect(sanitizeVocabCard({ ...base, kind: 'spell' })).toBeUndefined();
    expect(sanitizeVocabCard({ ...base, source: 'web' })).toBeUndefined();
    expect(sanitizeVocabCard({ ...base, addedByUser: 'no' })).toBeUndefined();
    expect(sanitizeVocabCard({ ...base, createdAt: 'now' })).toBeUndefined();
    expect(sanitizeVocabCard({ ...base, introducedAt: Number.NaN })).toBeUndefined();
    expect(sanitizeVocabCard({ ...base, fsrs: undefined })).toBeUndefined();
    for (const key of [
      'due',
      'stability',
      'difficulty',
      'elapsedDays',
      'scheduledDays',
      'learningSteps',
      'reps',
      'lapses',
      'lastReview',
    ] as const) {
      expect(sanitizeVocabCard({ ...base, fsrs: { ...base.fsrs, [key]: Infinity } })).toBe(
        undefined,
      );
      expect(sanitizeVocabCard({ ...base, fsrs: { ...base.fsrs, [key]: Number.NaN } })).toBe(
        undefined,
      );
    }
    expect(sanitizeVocabCard({ ...base, fsrs: { ...base.fsrs, learningSteps: undefined } })).toBe(
      undefined,
    );
    expect(sanitizeVocabCard({ ...base, fsrs: { ...base.fsrs, state: 4 } })).toBeUndefined();
    expect(sanitizeVocabCard({ ...base, fsrs: { ...base.fsrs, state: 1.5 } })).toBeUndefined();
  });
});

describe('sanitizeReviewLog', () => {
  it('accepts ratings 1 to 4', () => {
    for (const rating of [1, 2, 3, 4] as const) {
      const log = makeLog({ id: 'l', rating, elapsedMs: 10 });
      expect(sanitizeReviewLog(log)).toEqual(log);
    }
  });

  it('rejects ratings out of range and corrupt rows', () => {
    const base = makeLog({ id: 'l' });
    for (const rating of [0, 5, 2.5, '3', Number.NaN]) {
      expect(sanitizeReviewLog({ ...base, rating })).toBeUndefined();
    }
    expect(sanitizeReviewLog(null)).toBeUndefined();
    expect(sanitizeReviewLog({ ...base, cardId: 2 })).toBeUndefined();
    expect(sanitizeReviewLog({ ...base, kind: 'other' })).toBeUndefined();
    expect(sanitizeReviewLog({ ...base, reviewedAt: Infinity })).toBeUndefined();
    expect(sanitizeReviewLog({ ...base, elapsedMs: 'slow' })).toBeUndefined();
  });
});

describe('sanitizeOwnWord', () => {
  it('accepts a valid own word with and without optional fields', () => {
    const minimal = makeOwnWord({ id: 'own-w' });
    expect(sanitizeOwnWord(minimal)).toEqual(minimal);
    const full = makeOwnWord({ id: 'own-w', definition: 'd', example: 'e', answer: 'a' });
    expect(sanitizeOwnWord(full)).toEqual(full);
  });

  it('rejects corrupt rows', () => {
    const base = makeOwnWord({ id: 'own-w' });
    expect(sanitizeOwnWord(undefined)).toBeUndefined();
    expect(sanitizeOwnWord({ ...base, id: 'b1-word-0001' })).toBeUndefined();
    expect(sanitizeOwnWord({ ...base, id: 'w1' })).toBeUndefined();
    expect(sanitizeOwnWord({ ...base, level: 'C1' })).toBeUndefined();
    expect(sanitizeOwnWord({ ...base, word: 3 })).toBeUndefined();
    expect(sanitizeOwnWord({ ...base, translation: null })).toBeUndefined();
    expect(sanitizeOwnWord({ ...base, example: 7 })).toBeUndefined();
    expect(sanitizeOwnWord({ ...base, createdFrom: null })).toBeUndefined();
    expect(
      sanitizeOwnWord({ ...base, createdFrom: { activity: 'writing', taskId: 'x' } }),
    ).toBeUndefined();
    expect(sanitizeOwnWord({ ...base, createdAt: Number.NaN })).toBeUndefined();
  });
});

describe('newOwnWordId', () => {
  it('returns unique ids accepted by sanitizeOwnWord', () => {
    const a = newOwnWordId();
    const b = newOwnWordId();
    expect(a).toMatch(/^own-[0-9a-f-]{36}$/);
    expect(a).not.toBe(b);
    expect(sanitizeOwnWord(makeOwnWord({ id: a }))?.id).toBe(a);
  });
});
