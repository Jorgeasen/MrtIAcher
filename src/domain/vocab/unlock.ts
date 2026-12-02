import type { VocabCard } from './types';

/** A produce card unlocks when the recognise card has been stable for a week. */
export const PRODUCE_UNLOCK_STABILITY_DAYS = 7;

/** Kept out of `fsrs.ts` so that code needing only this rule does not load `ts-fsrs`. */
export function shouldUnlockProduce(recognise: VocabCard): boolean {
  return (
    recognise.kind === 'recognise' && recognise.fsrs.stability >= PRODUCE_UNLOCK_STABILITY_DAYS
  );
}
