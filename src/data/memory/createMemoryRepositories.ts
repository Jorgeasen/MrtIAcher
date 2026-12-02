import { newestCompleted, taskIdsNewestFirst, type Attempt } from '../attempts';
import type { Repositories } from '../repositories';
import { createMemoryRecordingRepository } from './recordingRepository';
import { mergeSettings, sanitizeSettings, type Settings } from '../settings';
import { createMemoryMockExamRepository } from './mockExamRepository';
import { createMemoryVocabRepository } from './vocabRepository';

export function createMemoryRepositories(): Repositories {
  let current: Settings = sanitizeSettings(undefined);
  const attempts = new Map<string, Attempt>();
  const ofActivity = (activity: string) =>
    [...attempts.values()].filter((a) => a.activity === activity);
  return {
    settings: {
      get: () => Promise.resolve(structuredClone(current)),
      update: (patch) => {
        current = mergeSettings(current, patch);
        return Promise.resolve(structuredClone(current));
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
            limit,
          ),
        ),
    },
    recordings: createMemoryRecordingRepository(),
    vocab: createMemoryVocabRepository(),
    mockExams: createMemoryMockExamRepository(),
  };
}
