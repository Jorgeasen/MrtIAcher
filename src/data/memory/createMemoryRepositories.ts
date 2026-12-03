import { newestCompleted, taskIdsNewestFirst, type Attempt } from '../attempts';
import type { Repositories } from '../repositories';
import { createMemoryRecordingRepository } from './recordingRepository';
import { mergeSettings, sanitizeSettings } from '../settings';
import { createMemoryBackupRepository, type MemoryState } from './backupRepository';
import { createMemoryMockExamRepository } from './mockExamRepository';
import { createMemoryVocabRepository } from './vocabRepository';

export function createMemoryRepositories(): Repositories {
  const state: MemoryState = {
    settings: sanitizeSettings(undefined),
    attempts: new Map<string, Attempt>(),
    mockExams: new Map(),
    vocab: { cards: new Map(), words: new Map(), logs: new Map() },
  };
  const { attempts } = state;
  const ofActivity = (activity: string) =>
    [...attempts.values()].filter((a) => a.activity === activity);
  return {
    settings: {
      get: () => Promise.resolve(structuredClone(state.settings)),
      update: (patch) => {
        state.settings = mergeSettings(state.settings, patch);
        return Promise.resolve(structuredClone(state.settings));
      },
    },
    attempts: {
      save: (attempt) => {
        attempts.set(attempt.id, structuredClone(attempt));
        return Promise.resolve();
      },
      get: (id) => {
        const found = attempts.get(id);
        return Promise.resolve(found ? structuredClone(found) : undefined);
      },
      getInProgress: (activity) => {
        const found = ofActivity(activity).find(
          (a) => a.status === 'in-progress' && a.mockExamId === undefined,
        );
        return Promise.resolve(found ? structuredClone(found) : undefined);
      },
      getInProgressForMock: (mockExamId, activity) => {
        const found = ofActivity(activity).find(
          (a) => a.status === 'in-progress' && a.mockExamId === mockExamId,
        );
        return Promise.resolve(found ? structuredClone(found) : undefined);
      },
      listRecent: (activity, limit) =>
        Promise.resolve(structuredClone(newestCompleted(ofActivity(activity), limit))),
      recentTaskIds: (activity, limit) =>
        Promise.resolve(
          taskIdsNewestFirst(
            newestCompleted(ofActivity(activity), Number.POSITIVE_INFINITY),
            limit ?? Number.POSITIVE_INFINITY,
          ),
        ),
    },
    recordings: createMemoryRecordingRepository(),
    vocab: createMemoryVocabRepository(state.vocab),
    mockExams: createMemoryMockExamRepository(state.mockExams),
    backup: createMemoryBackupRepository(state),
  };
}
