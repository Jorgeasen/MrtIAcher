import type { Repositories } from '../repositories';
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '../settings';

export function createMemoryRepositories(): Repositories {
  let current: Settings = { ...DEFAULT_SETTINGS };
  return {
    settings: {
      get: () => Promise.resolve({ ...current }),
      update: (patch) => {
        current = sanitizeSettings({ ...current, ...patch });
        return Promise.resolve({ ...current });
      },
    },
  };
}
