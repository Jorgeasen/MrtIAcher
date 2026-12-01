import type { Repositories } from '../repositories';
import { sanitizeSettings } from '../settings';
import { SETTINGS_ID, type MrtIAcherDB } from './db';

export function createDexieRepositories(db: MrtIAcherDB): Repositories {
  const read = async () => sanitizeSettings(await db.settings.get(SETTINGS_ID));
  return {
    settings: {
      get: read,
      update: async (patch) => {
        const next = sanitizeSettings({ ...(await read()), ...patch });
        await db.settings.put({ id: SETTINGS_ID, ...next });
        return next;
      },
    },
  };
}
