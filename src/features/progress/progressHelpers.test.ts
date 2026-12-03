import { describe, expect, it } from 'vitest';
import { computeExamResult, type ActivityMark } from '../../domain/scoring';
import { newFsrsState } from '../../domain/vocab/fsrs';
import type { VocabCard } from '../../domain/vocab/types';
import { CTX } from '../../test/progressFixtures';
import { distanceTo, holdingBack, lastDays, vocabCounts } from './progressHelpers';

const rule = CTX.spec.passRule;
function result(m: Partial<Record<string, ActivityMark>>) {
  return computeExamResult(
    {
      reading: 'pending',
      listening: 'pending',
      writing: 'pending',
      speaking: 'pending',
      mediation: 'pending',
      ...m,
    },
    rule,
  );
}

describe('holdingBack', () => {
  it('is the lowest mark below the minimum, even with pending activities', () => {
    expect(holdingBack(result({ reading: 4, listening: 3 }), rule)).toEqual({
      activity: 'listening',
      kind: 'low',
    });
  });
  it('is a pending activity when nothing fails', () => {
    expect(holdingBack(result({ reading: 8, listening: 7 }), rule)?.kind).toBe('pending');
  });
  it('an untried activity takes the place of a pending one, in the same order', () => {
    const r = result({ reading: 8, writing: 'pending' });
    expect(holdingBack(r, rule, { listening: true })).toEqual({
      activity: 'listening',
      kind: 'untried',
    });
    expect(holdingBack(r, rule, { writing: true })).toEqual({
      activity: 'listening',
      kind: 'pending',
    });
  });
  it('a low mark still comes before an untried activity', () => {
    expect(holdingBack(result({ reading: 4 }), rule, { listening: true })).toEqual({
      activity: 'reading',
      kind: 'low',
    });
  });
  it('is the lowest mark when all passed but the mean is short', () => {
    const r = result({ reading: 5, listening: 5, writing: 5, speaking: 6, mediation: 6 });
    expect(holdingBack(r, rule)).toEqual({ activity: 'reading', kind: 'low' });
  });
  it('is undefined when everything is fine', () => {
    const r = result({ reading: 8, listening: 8, writing: 8, speaking: 8, mediation: 8 });
    expect(holdingBack(r, rule)).toBeUndefined();
  });
});

it('distanceTo is 0 once reached and has no float noise', () => {
  expect(distanceTo(6.5, 6.5)).toBe(0);
  expect(distanceTo(7, 5)).toBe(0);
  expect(distanceTo(4.4, 6.5)).toBe(2.1);
});

it('lastDays gives consecutive local day starts ending today', () => {
  const now = new Date(2026, 11, 3, 15, 0).getTime();
  const days = lastDays(now, 28);
  expect(days).toHaveLength(28);
  expect(days[27]).toBe(new Date(2026, 11, 3).getTime());
  expect(days[0]).toBe(new Date(2026, 10, 6).getTime());
});

it('vocabCounts: review state is learned, other states learning; only the given words', () => {
  const card = (
    id: string,
    wordId: string,
    state: 0 | 1 | 2 | 3,
    kind = 'recognise',
  ): VocabCard => ({
    id,
    wordId,
    kind: kind as VocabCard['kind'],
    source: 'deck',
    addedByUser: false,
    fsrs: { ...newFsrsState(0), state },
    createdAt: 0,
  });
  const cards = [
    card('1', 'a', 2),
    card('2', 'b', 1),
    card('3', 'c', 3),
    card('4', 'd', 2),
    card('5', 'a', 2, 'produce'),
  ];
  expect(vocabCounts(cards, new Set(['a', 'b', 'c']))).toEqual({ learned: 1, learning: 2 });
});
