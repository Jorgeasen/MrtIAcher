import {
  compareOwnWords,
  isIntroducedBySessionSince,
  isOwnCardOf,
  isOwnWordId,
  requireValid,
  sanitizeOwnWord,
  sanitizeReviewLog,
  sanitizeVocabCard,
  type VocabRepository,
} from '../vocab';
import type { MrtIAcherDB } from './db';

export function createDexieVocabRepository(db: MrtIAcherDB): VocabRepository {
  // Primary-key order (by id); corrupt rows are skipped.
  const allCards = async () =>
    (await db.vocabCards.toArray()).flatMap((row) => sanitizeVocabCard(row) ?? []);
  return {
    listCards: allCards,
    saveCard: async (card) => {
      await db.vocabCards.put(requireValid(card, sanitizeVocabCard, 'card'));
    },
    review: async (card, log) => {
      const cleanCard = requireValid(card, sanitizeVocabCard, 'card');
      const cleanLog = requireValid(log, sanitizeReviewLog, 'review log');
      await db.transaction('rw', db.vocabCards, db.reviewLogs, async () => {
        await db.vocabCards.put(cleanCard);
        // `add` rejects a duplicate id, which aborts the transaction and rolls back the card.
        await db.reviewLogs.add(cleanLog);
      });
    },
    countIntroducedSince: async (since) =>
      (await allCards()).filter((card) => isIntroducedBySessionSince(card, since)).length,
    listOwnWords: async () =>
      (await db.ownWords.toArray())
        .flatMap((row) => sanitizeOwnWord(row) ?? [])
        .sort(compareOwnWords),
    saveOwnWord: async (word) => {
      await db.ownWords.put(requireValid(word, sanitizeOwnWord, 'own word'));
    },
    deleteOwnWord: async (id) => {
      if (!isOwnWordId(id)) return;
      await db.transaction('rw', db.ownWords, db.vocabCards, db.reviewLogs, async () => {
        await db.ownWords.delete(id);
        // Only own cards: a deck card sharing the wordId (should never happen) keeps its history.
        const cardIds = (await db.vocabCards.where('wordId').equals(id).toArray())
          .filter((row) => isOwnCardOf(row, id))
          .map((row) => row.id);
        await db.vocabCards.bulkDelete(cardIds);
        await db.reviewLogs.where('cardId').anyOf(cardIds).delete();
      });
    },
    listLogs: async (since) => {
      // The reviewedAt index orders by reviewedAt, ties by primary key (id).
      const rows =
        since === undefined
          ? await db.reviewLogs.orderBy('reviewedAt').toArray()
          : await db.reviewLogs.where('reviewedAt').aboveOrEqual(since).toArray();
      return rows.flatMap((row) => sanitizeReviewLog(row) ?? []);
    },
  };
}
