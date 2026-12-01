import Dexie, { type EntityTable } from 'dexie';
import type { Settings } from '../settings';

export const SETTINGS_ID = 'singleton';

export type SettingsRow = Settings & { id: string };

export class MrtIAcherDB extends Dexie {
  settings!: EntityTable<SettingsRow, 'id'>;

  constructor(name = 'mrtiacher') {
    super(name);
    this.version(1).stores({ settings: 'id' });
  }
}
