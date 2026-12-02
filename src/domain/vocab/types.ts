/** User's self-rating after a review: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export type Rating = 1 | 2 | 3 | 4;

/** Recognise: word → meaning. Produce: definition + gapped sentence → type the word. */
export type CardKind = 'recognise' | 'produce';

/**
 * Serialisable FSRS scheduling state of one card (dates as epoch ms).
 * `state`: 0 New, 1 Learning, 2 Review, 3 Relearning.
 * `learningSteps` is the position inside the (re)learning steps; it is stored so that the
 * round trip with the scheduler is lossless.
 * `elapsedDays` is informational: whole days between the previous review and the last one.
 */
export interface FsrsState {
  due: number;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: 0 | 1 | 2 | 3;
  lastReview?: number;
}

export interface VocabCard {
  id: string;
  wordId: string;
  kind: CardKind;
  source: 'deck' | 'own';
  /**
   * True when the user added the word from an exercise (deck or own word): the card enters the
   * session at once and its introduction does not count against the daily limit of new cards.
   * False for cards the daily session introduces (deck words, unlocked produce cards).
   */
  addedByUser: boolean;
  fsrs: FsrsState;
  createdAt: number;
  /** First time the card was shown in a session. */
  introducedAt?: number;
}

export interface ReviewLog {
  id: string;
  cardId: string;
  wordId: string;
  kind: CardKind;
  rating: Rating;
  reviewedAt: number;
  elapsedMs?: number;
}
