import { describe, expect, it } from 'vitest';
import { newFsrsState } from './fsrs';
import { PRODUCE_UNLOCK_STABILITY_DAYS, shouldUnlockProduce } from './unlock';
import type { FsrsState, VocabCard } from './types';

const NOW = Date.UTC(2026, 11, 2, 10, 0, 0);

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
