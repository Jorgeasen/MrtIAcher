import Dexie, { type EntityTable } from 'dexie';
import type { Attempt } from '../attempts';
import type { Recording } from '../recordings';
import type { Settings } from '../settings';

export const SETTINGS_ID = 'singleton';

export type SettingsRow = Settings & { id: string };

export class MrtIAcherDB extends Dexie {
  settings!: EntityTable<SettingsRow, 'id'>;
  attempts!: EntityTable<Attempt, 'id'>;
  recordings!: EntityTable<Recording, 'id'>;

  constructor(name = 'mrtiacher') {
    super(name);
    this.version(1).stores({ settings: 'id' });
    // v2 only adds the attempts table; existing settings rows need no data migration.
    this.version(2).stores({
      settings: 'id',
      attempts: '&id, activity, status, startedAt, [activity+status]',
    });
    // v3 only adds the recordings table (speaking audio as ArrayBuffer); no data migration.
    this.version(3).stores({
      settings: 'id',
      attempts: '&id, activity, status, startedAt, [activity+status]',
      recordings: '&id, attemptId, createdAt',
    });
  }
}
