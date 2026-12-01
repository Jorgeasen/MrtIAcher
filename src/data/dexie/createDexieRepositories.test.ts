import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { Attempt } from '../attempts';
import { makeAttempt, runAttemptRepositoryContract } from '../attemptRepository.contract';
import { DEFAULT_SETTINGS } from '../settings';
import { runSettingsRepositoryContract } from '../settingsRepository.contract';
import { createDexieRepositories } from './createDexieRepositories';
import { MrtIAcherDB, type SettingsRow } from './db';

let counter = 0;
const opened: MrtIAcherDB[] = [];
const names: string[] = [];

function uniqueName(): string {
  counter += 1;
  const name = `mrtiacher-test-${counter}-${Math.random().toString(36).slice(2)}`;
  names.push(name);
  return name;
}

function openDb(name: string): MrtIAcherDB {
  const db = new MrtIAcherDB(name);
  opened.push(db);
  return db;
}

afterEach(async () => {
  for (const db of opened.splice(0)) db.close();
  for (const name of names.splice(0)) await MrtIAcherDB.delete(name);
});

runSettingsRepositoryContract('dexie', () =>
  Promise.resolve(createDexieRepositories(openDb(uniqueName())).settings),
);

runAttemptRepositoryContract('dexie', () =>
  Promise.resolve(createDexieRepositories(openDb(uniqueName())).attempts),
);

describe('Dexie specifics', () => {
  it('ignores corrupt attempt rows written directly to the table', async () => {
    const db = openDb(uniqueName());
    const repo = createDexieRepositories(db).attempts;
    await repo.save(makeAttempt({ id: 'good', finishedAt: 100 }));
    await db.attempts.put({
      id: 'bad',
      activity: 'reading',
      status: 'completed',
      startedAt: 1,
      finishedAt: 200,
    } as unknown as Attempt);
    expect(await repo.get('bad')).toBeUndefined();
    expect((await repo.listRecent('reading', 10)).map((a) => a.id)).toEqual(['good']);
    expect(await repo.recentTaskIds('reading', 10)).toEqual(['task-good']);
  });

  it('sanitizes invalid rows written directly to the table', async () => {
    const db = openDb(uniqueName());
    await db.settings.put({
      id: 'singleton',
      uiLanguage: 'de',
      targetLevel: 'C1',
    } as unknown as SettingsRow);
    expect(await createDexieRepositories(db).settings.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists across database instances', async () => {
    const name = uniqueName();
    await createDexieRepositories(openDb(name)).settings.update({ uiLanguage: 'es' });
    const second = createDexieRepositories(openDb(name));
    expect((await second.settings.get()).uiLanguage).toBe('es');
  });
});
