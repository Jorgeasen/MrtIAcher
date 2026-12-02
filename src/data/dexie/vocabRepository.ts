import {
  compareOwnWords,
  isIntroducedBySessionSince,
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
    deleteOwnWord: (id) =>
      db.transaction('rw', db.ownWords, db.vocabCards, db.reviewLogs, async () => {
        await db.ownWords.delete(id);
        await db.vocabCards.where('wordId').equals(id).delete();
        await db.reviewLogs.where('wordId').equals(id).delete();
      }),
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
