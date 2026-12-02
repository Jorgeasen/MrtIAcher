import { shouldUnlockProduce } from './fsrs';
import type { CardKind, VocabCard } from './types';

export interface SessionInput {
  /** Every stored card (any word, any kind). */
  cards: readonly VocabCard[];
  /** Words the user added from exercises (deck or own): they enter now and don't count. */
  userAddedWordIds: ReadonlySet<string>;
  /** Deck words of the active topics, in deck order. */
  activeDeckWordIds: readonly string[];
  /** Words that still exist: words of any deck plus own words. Cards of other words are left out. */
  validWordIds: ReadonlySet<string>;
  /** Words that cannot have a produce card (own words without an example sentence). */
  noProduceWordIds?: ReadonlySet<string>;
  /** New cards (deck words and unlocked produce cards) already introduced today. */
  introducedToday: number;
  newPerDay: number;
  now: number;
}

/**
 * A card to show for the first time. `existing` is the stored card when it was already created
 * but never shown; otherwise the caller creates it (`newFsrsState`). `counted` tells whether it
 * uses up one of the day's new cards (false for words the user added from exercises).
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

/** Due cards first, then new cards up to the daily limit; never both kinds of a word. */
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

  for (const wordId of input.userAddedWordIds) offer(wordId, 'recognise', false);

  let remaining = Math.max(0, input.newPerDay - input.introducedToday);
  for (const card of valid) {
    if (remaining === 0) break;
    if (!isIntroduced(card) || !shouldUnlockProduce(card)) continue;
    if (input.noProduceWordIds?.has(card.wordId)) continue;
    if (offer(card.wordId, 'produce', true)) remaining -= 1;
  }
  for (const wordId of input.activeDeckWordIds) {
    if (remaining === 0) break;
    if (offer(wordId, 'recognise', true)) remaining -= 1;
  }

  return { due, fresh };
}
