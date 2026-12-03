import { newestCompleted, sanitizeAttempt, taskIdsNewestFirst, type Attempt } from '../attempts';
import type { Repositories } from '../repositories';
import { mergeSettings, sanitizeSettings } from '../settings';
import { createDexieBackupRepository } from './backupRepository';
import { createDexieRecordingRepository } from './recordingRepository';
import { createDexieMockExamRepository } from './mockExamRepository';
import { createDexieVocabRepository } from './vocabRepository';
import { SETTINGS_ID, type MrtIAcherDB } from './db';

export function createDexieRepositories(db: MrtIAcherDB): Repositories {
  const read = async () => sanitizeSettings(await db.settings.get(SETTINGS_ID));
  const completedOf = async (activity: string): Promise<Attempt[]> => {
    const rows = await db.attempts
      .where('[activity+status]')
      .equals([activity, 'completed'])
      .toArray();
    return rows.flatMap((row) => sanitizeAttempt(row) ?? []);
  };
  return {
    settings: {
      get: read,
      update: (patch) =>
        db.transaction('rw', db.settings, async () => {
          const next = mergeSettings(await read(), patch);
          await db.settings.put({ id: SETTINGS_ID, ...next });
          return next;
        }),
    },
    attempts: {
      save: async (attempt) => {
        await db.attempts.put(attempt);
      },
      get: async (id) => sanitizeAttempt(await db.attempts.get(id)),
      getInProgress: async (activity) => {
        const rows = await db.attempts
          .where('[activity+status]')
          .equals([activity, 'in-progress'])
          .toArray();
        for (const row of rows) {
          const attempt = sanitizeAttempt(row);
          if (attempt && attempt.mockExamId === undefined) return attempt;
        }
        return undefined;
      },
      getInProgressForMock: async (mockExamId, activity) => {
        const rows = await db.attempts.where('mockExamId').equals(mockExamId).toArray();
        for (const row of rows) {
          const attempt = sanitizeAttempt(row);
          if (attempt && attempt.activity === activity && attempt.status === 'in-progress') {
            return attempt;
          }
        }
        return undefined;
      },
      listRecent: async (activity, limit) => newestCompleted(await completedOf(activity), limit),
      recentTaskIds: async (activity, limit) =>
        taskIdsNewestFirst(
          newestCompleted(await completedOf(activity), Number.POSITIVE_INFINITY),
          limit ?? Number.POSITIVE_INFINITY,
        ),
    },
    recordings: createDexieRecordingRepository(db),
    vocab: createDexieVocabRepository(db),
    mockExams: createDexieMockExamRepository(db),
    backup: createDexieBackupRepository(db),
  };
}
