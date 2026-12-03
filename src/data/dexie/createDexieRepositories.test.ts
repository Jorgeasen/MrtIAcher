import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Attempt } from '../attempts';
import { runBackupRepositoryContract } from '../backupRepository.contract';
import { makeAttempt, runAttemptRepositoryContract } from '../attemptRepository.contract';
import { runMockExamRepositoryContract } from '../mockExamRepository.contract';
import { makeRecording, runRecordingRepositoryContract } from '../recordingRepository.contract';
import type { Recording } from '../recordings';
import { DEFAULT_SETTINGS } from '../settings';
import { runSettingsRepositoryContract } from '../settingsRepository.contract';
import type { ReviewLog, VocabCard } from '../../domain/vocab/types';
import type { OwnWord } from '../vocab';
import {
  makeCard,
  makeLog,
  makeOwnWord,
  runVocabRepositoryContract,
} from '../vocabRepository.contract';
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

runRecordingRepositoryContract('dexie', () =>
  Promise.resolve(createDexieRepositories(openDb(uniqueName())).recordings),
);

runVocabRepositoryContract('dexie', () =>
  Promise.resolve(createDexieRepositories(openDb(uniqueName())).vocab),
);

runMockExamRepositoryContract('dexie', () =>
  Promise.resolve(createDexieRepositories(openDb(uniqueName())).mockExams),
);

runBackupRepositoryContract('dexie', () =>
  Promise.resolve(createDexieRepositories(openDb(uniqueName()))),
);

describe('Dexie specifics', () => {
  it('ignores corrupt vocabulary rows written directly to the tables', async () => {
    const db = openDb(uniqueName());
    const repo = createDexieRepositories(db).vocab;
    const card = makeCard({ id: 'good', introducedAt: 10 });
    const log = makeLog({ id: 'good-log', cardId: 'good' });
    const word = makeOwnWord({ id: 'own-good-word' });
    await repo.review(card, log);
    await repo.saveOwnWord(word);
    await db.vocabCards.put({
      ...makeCard({ id: 'bad', introducedAt: 20 }),
      fsrs: { due: 'soon' },
    } as unknown as VocabCard);
    await db.reviewLogs.put({ ...makeLog({ id: 'bad-log' }), rating: 9 } as unknown as ReviewLog);
    await db.ownWords.put({ id: 'bad-word', word: 'x' } as unknown as OwnWord);
    expect(await repo.listCards()).toEqual([card]);
    expect(await repo.countIntroducedSince(0)).toBe(1);
    expect(await repo.listLogs()).toEqual([log]);
    expect(await repo.listOwnWords()).toEqual([word]);
  });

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

  it('ignores corrupt recording rows written directly to the table', async () => {
    const db = openDb(uniqueName());
    const repo = createDexieRepositories(db).recordings;
    await repo.save(makeRecording('good', 100), []);
    await db.recordings.put({
      id: 'bad',
      attemptId: 'a',
      createdAt: 200,
      mimeType: 'audio/webm',
      durationMs: 1,
      data: 'not bytes',
    } as unknown as Recording);
    expect(await repo.get('bad')).toBeUndefined();
    expect((await repo.listRecent(10)).map((r) => r.id)).toEqual(['good']);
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

  it('import: a table that fails to write rolls back the tables written before it', async () => {
    const db = openDb(uniqueName());
    const repos = createDexieRepositories(db);
    await repos.attempts.save(makeAttempt({ id: 'mine' }));
    const before = await repos.backup.exportData();
    const failing = vi.spyOn(db.reviewLogs, 'bulkPut').mockRejectedValue(new Error('disk full'));
    await expect(
      repos.backup.importData({
        ...before,
        attempts: [...before.attempts, makeAttempt({ id: 'theirs' })],
        settings: { ...before.settings, vocab: { newPerDay: 10, activeTopics: { B2: ['art'] } } },
        reviewLogs: [makeLog({ id: 'l-new' })],
      }),
    ).rejects.toThrow('disk full');
    expect(failing).toHaveBeenCalled();
    failing.mockRestore();
    expect(await repos.backup.exportData()).toEqual(before);
    expect(await db.attempts.get('theirs')).toBeUndefined();
  });

  it('import: corrupt stored rows are skipped on export and left untouched', async () => {
    const db = openDb(uniqueName());
    const repos = createDexieRepositories(db);
    await db.attempts.put({ id: 'corrupt', tasks: 'x' } as unknown as Attempt);
    expect((await repos.backup.exportData()).attempts).toEqual([]);
    await repos.backup.importData({
      ...(await repos.backup.exportData()),
      attempts: [makeAttempt({ id: 'a' })],
    });
    expect(await db.attempts.get('corrupt')).toEqual({ id: 'corrupt', tasks: 'x' });
  });
});
