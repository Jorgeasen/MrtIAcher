import { newestCompleted, taskIdsNewestFirst, type Attempt } from '../attempts';
import type { Repositories } from '../repositories';
import { createMemoryRecordingRepository } from './recordingRepository';
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '../settings';

export function createMemoryRepositories(): Repositories {
  let current: Settings = { ...DEFAULT_SETTINGS };
  const attempts = new Map<string, Attempt>();
  const ofActivity = (activity: string) =>
    [...attempts.values()].filter((a) => a.activity === activity);
  return {
    settings: {
      get: () => Promise.resolve({ ...current }),
      update: (patch) => {
        current = sanitizeSettings({ ...current, ...patch });
        return Promise.resolve({ ...current });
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
        const found = ofActivity(activity).find((a) => a.status === 'in-progress');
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
  };
}
