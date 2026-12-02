/**
 * The only module that imports `ts-fsrs`. It wraps the library's synchronous scheduler
 * (`fsrs()`, FSRS-6, default parameters) and converts its cards (with `Date`s) to and from
 * the serialisable `FsrsState` (epoch ms).
 */
import { createEmptyCard, fsrs, type Card } from 'ts-fsrs';
import type { FsrsState, Rating, ReviewLog, VocabCard } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A produce card unlocks when the recognise card has been stable for a week. */
export const PRODUCE_UNLOCK_STABILITY_DAYS = 7;

/*
 * Pinned on purpose: the legacy synchronous `fsrs()` API runs FSRS-6. ts-fsrs 6's new
 * `DefaultScheduler` is async and defaults to FSRS-7, whose memory state is not compatible:
 * migrating to FSRS-7 requires replaying the full ReviewLog history to rebuild every card.
 */
const scheduler = fsrs();

export function toLibCard(state: FsrsState): Card {
  return {
    due: new Date(state.due),
    stability: state.stability,
    difficulty: state.difficulty,
    scheduled_days: state.scheduledDays,
    learning_steps: state.learningSteps,
    reps: state.reps,
    lapses: state.lapses,
    state: state.state,
    last_review: state.lastReview === undefined ? undefined : new Date(state.lastReview),
  };
}

export function fromLibCard(card: Card, elapsedDays: number): FsrsState {
  const state: FsrsState = {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
  };
  if (card.last_review !== undefined) state.lastReview = card.last_review.getTime();
  return state;
}

export function newFsrsState(now: number): FsrsState {
  return fromLibCard(createEmptyCard(now), 0);
}

export function reviewCard(
  card: VocabCard,
  rating: Rating,
  now: number,
): { card: VocabCard; log: Omit<ReviewLog, 'id' | 'elapsedMs'> } {
  const { lastReview } = card.fsrs;
  const elapsedDays = lastReview === undefined ? 0 : Math.floor((now - lastReview) / DAY_MS);
  const next = scheduler.next(toLibCard(card.fsrs), now, rating);
  return {
    card: {
      ...card,
      fsrs: fromLibCard(next.card, Math.max(0, elapsedDays)),
      introducedAt: card.introducedAt ?? now,
    },
    log: { cardId: card.id, wordId: card.wordId, kind: card.kind, rating, reviewedAt: now },
  };
}

export function shouldUnlockProduce(recognise: VocabCard): boolean {
  return (
    recognise.kind === 'recognise' && recognise.fsrs.stability >= PRODUCE_UNLOCK_STABILITY_DAYS
  );
}
