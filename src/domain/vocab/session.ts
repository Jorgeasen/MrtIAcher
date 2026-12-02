import { startOfLocalDay } from './answer';
import { shouldUnlockProduce } from './unlock';
import type { CardKind, VocabCard } from './types';

export interface SessionInput {
  /**
   * Every stored card (any word, any kind). Cards with `addedByUser` that were never shown are
   * the words the user added from exercises: they enter first and don't count against the limit.
   */
  cards: readonly VocabCard[];
  /** Deck words of the active topics, in deck order. */
  activeDeckWordIds: readonly string[];
  /** Words that still exist: words of any deck plus own words. Cards of other words are left out. */
  validWordIds: ReadonlySet<string>;
  /** Words that cannot have a produce card (own words without an example sentence). */
  noProduceWordIds: ReadonlySet<string>;
  /** Daily limit of new cards; floored, and anything not finite or below 0 means 0. */
  newPerDay: number;
  now: number;
}

/**
 * A card to show for the first time. `existing` is the stored card when it was already created
 * but never shown; otherwise the caller creates it (`newFsrsState`, `addedByUser: false`).
 * `counted` tells whether it uses up one of the day's new cards (false for user-added words).
 */
export interface FreshItem {
  wordId: string;
  kind: CardKind;
  counted: boolean;
  existing?: VocabCard;
}

export interface Session {
  /** Introduced cards due now, most overdue first. */
  due: VocabCard[];
  /** New cards in order: user-added words, then unlocked produce cards, then new deck words. */
  fresh: FreshItem[];
}

function isIntroduced(card: VocabCard): boolean {
  return card.introducedAt !== undefined || card.fsrs.state !== 0;
}

function cardKey(wordId: string, kind: CardKind): string {
  return `${kind}:${wordId}`;
}

function dailyLimit(newPerDay: number): number {
  return Number.isFinite(newPerDay) ? Math.max(0, Math.floor(newPerDay)) : 0;
}

/**
 * Due cards first, then new cards; never both kinds of a word. The day's remaining new cards are
 * `newPerDay` minus the cards introduced since local midnight that were not added by the user.
 */
export function buildSession(input: SessionInput): Session {
  const { now, validWordIds } = input;
  const valid = input.cards.filter((card) => validWordIds.has(card.wordId));
  const byKey = new Map(valid.map((card) => [cardKey(card.wordId, card.kind), card]));
  const inSession = new Set<string>();

  const due: VocabCard[] = [];
  const dueCandidates = valid
    .filter((card) => isIntroduced(card) && card.fsrs.due <= now)
    .sort((a, b) => a.fsrs.due - b.fsrs.due || a.id.localeCompare(b.id));
  for (const card of dueCandidates) {
    if (inSession.has(card.wordId)) continue;
    inSession.add(card.wordId);
    due.push(card);
  }

  const fresh: FreshItem[] = [];
  /** Adds the card if it is new (absent or never shown) and its word is not in the session yet. */
  const offer = (wordId: string, kind: CardKind, counted: boolean): boolean => {
    if (inSession.has(wordId) || !validWordIds.has(wordId)) return false;
    const existing = byKey.get(cardKey(wordId, kind));
    if (existing && isIntroduced(existing)) return false;
    inSession.add(wordId);
    fresh.push(existing ? { wordId, kind, counted, existing } : { wordId, kind, counted });
    return true;
  };

  const userAdded = valid
    .filter((card) => card.addedByUser && !isIntroduced(card))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  for (const card of userAdded) offer(card.wordId, card.kind, false);

  const today = startOfLocalDay(now);
  const introducedToday = input.cards.filter(
    (card) => !card.addedByUser && card.introducedAt !== undefined && card.introducedAt >= today,
  ).length;
  let remaining = dailyLimit(input.newPerDay) - introducedToday;

  const unlocked = valid
    .filter(
      (card) =>
        isIntroduced(card) && shouldUnlockProduce(card) && !input.noProduceWordIds.has(card.wordId),
    )
    .sort(
      (a, b) =>
        (a.introducedAt ?? a.createdAt) - (b.introducedAt ?? b.createdAt) ||
        a.id.localeCompare(b.id),
    );
  for (const card of unlocked) {
    if (remaining <= 0) break;
    if (offer(card.wordId, 'produce', true)) remaining -= 1;
  }
  for (const wordId of input.activeDeckWordIds) {
    if (remaining <= 0) break;
    if (offer(wordId, 'recognise', true)) remaining -= 1;
  }

  return { due, fresh };
}
