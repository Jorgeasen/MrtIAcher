import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect, it } from 'vitest';
import { MrtIAcherDB } from './db';

it('upgrades a version(1) database to v2 keeping settings and adding an empty attempts table', async () => {
  const name = `mrtiacher-migration-${Math.random().toString(36).slice(2)}`;
  const legacy = new Dexie(name);
  legacy.version(1).stores({ settings: 'id' });
  await legacy.open();
  await legacy.table('settings').put({ id: 'singleton', uiLanguage: 'es', targetLevel: 'B2' });
  legacy.close();

  const db = new MrtIAcherDB(name);
  try {
    await db.open();
    expect(db.verno).toBe(2);
    expect(await db.settings.get('singleton')).toEqual({
      id: 'singleton',
      uiLanguage: 'es',
      targetLevel: 'B2',
    });
    expect(await db.attempts.count()).toBe(0);
  } finally {
    db.close();
    await Dexie.delete(name);
  }
});
