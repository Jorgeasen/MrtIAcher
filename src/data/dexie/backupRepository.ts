import { mergeBackup } from '../../domain/backup/merge';
import { sanitizeAttempt } from '../attempts';
import type { BackupData, BackupRepository } from '../backup/format';
import { sanitizeMockExam } from '../mockExams';
import { sanitizeSettings } from '../settings';
import { requireValid, sanitizeOwnWord, sanitizeReviewLog, sanitizeVocabCard } from '../vocab';
import { SETTINGS_ID, type MrtIAcherDB } from './db';

export function createDexieBackupRepository(db: MrtIAcherDB): BackupRepository {
  const tables = [
    db.settings,
    db.attempts,
    db.mockExams,
    db.vocabCards,
    db.ownWords,
    db.reviewLogs,
  ] as const;

  // Rows in primary-key order (by id); corrupt rows are skipped, as the other repositories do.
  const exportData = async (): Promise<BackupData> => ({
    settings: sanitizeSettings(await db.settings.get(SETTINGS_ID)),
    attempts: (await db.attempts.toArray()).flatMap((row) => sanitizeAttempt(row) ?? []),
    mockExams: (await db.mockExams.toArray()).flatMap((row) => sanitizeMockExam(row) ?? []),
    vocabCards: (await db.vocabCards.toArray()).flatMap((row) => sanitizeVocabCard(row) ?? []),
    ownWords: (await db.ownWords.toArray()).flatMap((row) => sanitizeOwnWord(row) ?? []),
    reviewLogs: (await db.reviewLogs.toArray()).flatMap((row) => sanitizeReviewLog(row) ?? []),
  });

  return {
    exportData: () => db.transaction('r', tables, exportData),
    // Read, merge and write in one read-write transaction: a throw anywhere (an invalid row, a
    // failed bulkPut) aborts it and IndexedDB rolls back every table. Upserts only, never a clear:
    // the merged data is a superset of what is stored (corrupt stored rows are left untouched).
    importData: (incoming) =>
      db.transaction('rw', tables, async () => {
        const { merged, summary } = mergeBackup(await exportData(), incoming);
        await db.settings.put({ id: SETTINGS_ID, ...sanitizeSettings(merged.settings) });
        await db.attempts.bulkPut(
          merged.attempts.map((row) => requireValid(row, sanitizeAttempt, 'attempt')),
        );
        await db.mockExams.bulkPut(
          merged.mockExams.map((row) => requireValid(row, sanitizeMockExam, 'mock exam')),
        );
        await db.vocabCards.bulkPut(
          merged.vocabCards.map((row) => requireValid(row, sanitizeVocabCard, 'card')),
        );
        await db.ownWords.bulkPut(
          merged.ownWords.map((row) => requireValid(row, sanitizeOwnWord, 'own word')),
        );
        await db.reviewLogs.bulkPut(
          merged.reviewLogs.map((row) => requireValid(row, sanitizeReviewLog, 'review log')),
        );
        return summary;
      }),
  };
}
