import type { ReviewLog, VocabCard } from '../../domain/vocab/types';
import {
  compareById,
  compareLogs,
  compareOwnWords,
  isIntroducedBySessionSince,
  isOwnCardOf,
  isOwnWordId,
  requireValid,
  sanitizeOwnWord,
  sanitizeReviewLog,
  sanitizeVocabCard,
  type OwnWord,
  type VocabRepository,
} from '../vocab';

/** Runs a synchronous write; an exception becomes a rejected promise. */
function write(apply: () => void): Promise<void> {
  return new Promise((resolve) => {
    apply();
    resolve();
  });
}

/** The maps behind the memory vocabulary repository (shared with the memory backup). */
export interface MemoryVocabStore {
  cards: Map<string, VocabCard>;
  words: Map<string, OwnWord>;
  logs: Map<string, ReviewLog>;
}

export function createMemoryVocabRepository(
  store: MemoryVocabStore = { cards: new Map(), words: new Map(), logs: new Map() },
): VocabRepository {
  const { cards, words, logs } = store;
  return {
    listCards: () =>
      Promise.resolve([...cards.values()].sort(compareById).map((c) => structuredClone(c))),
    saveCard: (card) =>
      write(() => {
        const clean = requireValid(card, sanitizeVocabCard, 'card');
        cards.set(clean.id, clean);
      }),
    review: (card, log) =>
      write(() => {
        // Validate everything before writing so that a failure leaves nothing behind.
        const cleanCard = requireValid(card, sanitizeVocabCard, 'card');
        const cleanLog = requireValid(log, sanitizeReviewLog, 'review log');
        if (logs.has(cleanLog.id)) throw new Error(`Review log ${cleanLog.id} already exists`);
        cards.set(cleanCard.id, cleanCard);
        logs.set(cleanLog.id, cleanLog);
      }),
    countIntroducedSince: (since) =>
      Promise.resolve(
        [...cards.values()].filter((card) => isIntroducedBySessionSince(card, since)).length,
      ),
    listOwnWords: () =>
      Promise.resolve([...words.values()].sort(compareOwnWords).map((w) => structuredClone(w))),
    saveOwnWord: (word) =>
      write(() => {
        const clean = requireValid(word, sanitizeOwnWord, 'own word');
        words.set(clean.id, clean);
      }),
    deleteOwnWord: (id) => {
      if (!isOwnWordId(id)) return Promise.resolve();
      words.delete(id);
      const cardIds = new Set(
        [...cards.values()].filter((c) => isOwnCardOf(c, id)).map((c) => c.id),
      );
      for (const cardId of cardIds) cards.delete(cardId);
      for (const log of [...logs.values()]) if (cardIds.has(log.cardId)) logs.delete(log.id);
      return Promise.resolve();
    },
    listLogs: (since) =>
      Promise.resolve(
        [...logs.values()]
          .filter((log) => since === undefined || log.reviewedAt >= since)
          .sort(compareLogs)
          .map((log) => structuredClone(log)),
      ),
  };
}
