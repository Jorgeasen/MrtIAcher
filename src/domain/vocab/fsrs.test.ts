import { describe, expect, it } from 'vitest';
import {
  fromLibCard,
  newFsrsState,
  PRODUCE_UNLOCK_STABILITY_DAYS,
  reviewCard,
  shouldUnlockProduce,
  toLibCard,
} from './fsrs';
import type { FsrsState, VocabCard } from './types';

const NOW = Date.UTC(2026, 11, 2, 10, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

function card(fsrs: FsrsState, overrides: Partial<VocabCard> = {}): VocabCard {
  return {
    id: 'c1',
    wordId: 'b1-word-reliable-adj',
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    fsrs,
    createdAt: NOW,
    ...overrides,
  };
}

describe('newFsrsState', () => {
  it('creates a new card due now', () => {
    const state = newFsrsState(NOW);
    expect(state).toMatchObject({ due: NOW, reps: 0, lapses: 0, state: 0, stability: 0 });
    expect(state.lastReview).toBeUndefined();
  });
});

describe('reviewCard', () => {
  it('Good on a new card schedules it after now with one rep', () => {
    const { card: next, log } = reviewCard(card(newFsrsState(NOW)), 3, NOW);
    expect(next.fsrs.due).toBeGreaterThan(NOW);
    expect(next.fsrs.reps).toBe(1);
    expect(next.fsrs.lastReview).toBe(NOW);
    expect(next.introducedAt).toBe(NOW);
    expect(log).toEqual({
      cardId: 'c1',
      wordId: 'b1-word-reliable-adj',
      kind: 'recognise',
      rating: 3,
      reviewedAt: NOW,
    });
  });

  it('Again on a new card keeps it due within a day', () => {
    const { card: next } = reviewCard(card(newFsrsState(NOW)), 1, NOW);
    expect(next.fsrs.due).toBeGreaterThanOrEqual(NOW);
    expect(next.fsrs.due - NOW).toBeLessThan(DAY);
  });

  it('keeps an existing introducedAt and does not mutate the input', () => {
    const input = card(newFsrsState(NOW - DAY), { introducedAt: NOW - DAY });
    const copy = structuredClone(input);
    const { card: next } = reviewCard(input, 4, NOW);
    expect(next.introducedAt).toBe(NOW - DAY);
    expect(input).toEqual(copy);
  });

  it('records the whole days elapsed since the previous review', () => {
    let current = reviewCard(card(newFsrsState(NOW)), 4, NOW).card;
    current = reviewCard(current, 3, NOW + 3 * DAY + 1000).card;
    expect(current.fsrs.elapsedDays).toBe(3);
  });
});

describe('FsrsState <-> ts-fsrs card', () => {
  it('round-trips without loss (dates as epoch ms)', () => {
    let current = card(newFsrsState(NOW));
    let t = NOW;
    for (const rating of [3, 3, 1, 2, 4] as const) {
      current = reviewCard(current, rating, t).card;
      const state = current.fsrs;
      expect(fromLibCard(toLibCard(state), state.elapsedDays)).toEqual(state);
      const lib = toLibCard(state);
      expect(toLibCard(fromLibCard(lib, 0))).toEqual(lib);
      expect(lib.due).toBeInstanceOf(Date);
      expect(lib.due.getTime()).toBe(state.due);
      t = state.due;
    }
  });

  it('omits lastReview for a never-reviewed card', () => {
    const state = fromLibCard(toLibCard(newFsrsState(NOW)), 0);
    expect('lastReview' in state).toBe(false);
  });
});

describe('shouldUnlockProduce', () => {
  it('unlocks when the recognise stability reaches 7 days', () => {
    expect(PRODUCE_UNLOCK_STABILITY_DAYS).toBe(7);
    const base = newFsrsState(NOW);
    expect(shouldUnlockProduce(card({ ...base, state: 2, stability: 6.9 }))).toBe(false);
    expect(shouldUnlockProduce(card({ ...base, state: 2, stability: 7 }))).toBe(true);
  });

  it('never unlocks from a produce card', () => {
    const base = newFsrsState(NOW);
    expect(shouldUnlockProduce(card({ ...base, stability: 30 }, { kind: 'produce' }))).toBe(false);
  });
});
