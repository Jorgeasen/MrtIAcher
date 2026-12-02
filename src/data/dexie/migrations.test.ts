import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect, it } from 'vitest';
import type { Attempt } from '../attempts';
import { createDexieRepositories } from './createDexieRepositories';
import { MrtIAcherDB } from './db';

it('upgrades a version(1) database to the latest keeping settings and adding empty tables', async () => {
  const name = `mrtiacher-migration-${Math.random().toString(36).slice(2)}`;
  const legacy = new Dexie(name);
  legacy.version(1).stores({ settings: 'id' });
  await legacy.open();
  await legacy.table('settings').put({ id: 'singleton', uiLanguage: 'es', targetLevel: 'B2' });
  legacy.close();

  const db = new MrtIAcherDB(name);
  try {
    await db.open();
    expect(db.verno).toBe(3);
    expect(await db.settings.get('singleton')).toEqual({
      id: 'singleton',
      uiLanguage: 'es',
      targetLevel: 'B2',
    });
    expect(await db.attempts.count()).toBe(0);
    expect(await db.recordings.count()).toBe(0);
  } finally {
    db.close();
    await Dexie.delete(name);
  }
});

it('reads a version(2) reading row unchanged next to a writing row', async () => {
  const name = `mrtiacher-migration-${Math.random().toString(36).slice(2)}`;
  const v2 = new Dexie(name);
  v2.version(1).stores({ settings: 'id' });
  v2.version(2).stores({
    settings: 'id',
    attempts: '&id, activity, status, startedAt, [activity+status]',
  });
  const reading = {
    id: 'r1',
    mode: 'task',
    level: 'B1',
    activity: 'reading',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: [{ taskId: 'b1-reading-matching-0001', answers: {}, plays: 0 }],
  };
  await v2.open();
  await v2.table('attempts').put(reading);
  v2.close();

  const db = new MrtIAcherDB(name);
  try {
    const repo = createDexieRepositories(db).attempts;
    const writing: Attempt = {
      id: 'w1',
      mode: 'task',
      level: 'B1',
      activity: 'writing',
      status: 'completed',
      startedAt: 3,
      finishedAt: 4,
      tasks: [{ taskId: 'b1-writing-email-0001', answers: {}, plays: 0, text: 'Hi' }],
    };
    await repo.save(writing);
    expect(await repo.get('r1')).toEqual(reading);
    expect(await repo.get('w1')).toEqual(writing);
    expect((await repo.listRecent('reading', 10)).map((a) => a.id)).toEqual(['r1']);
    expect((await repo.listRecent('writing', 10)).map((a) => a.id)).toEqual(['w1']);
  } finally {
    db.close();
    await Dexie.delete(name);
  }
});

it('opens a version(2) database with attempts and settings in v3 with everything unchanged', async () => {
  const name = `mrtiacher-migration-${Math.random().toString(36).slice(2)}`;
  const v2 = new Dexie(name);
  v2.version(1).stores({ settings: 'id' });
  v2.version(2).stores({
    settings: 'id',
    attempts: '&id, activity, status, startedAt, [activity+status]',
  });
  const settings = { id: 'singleton', uiLanguage: 'es', targetLevel: 'B2' };
  const writing = {
    id: 'w1',
    mode: 'task',
    level: 'B2',
    activity: 'writing',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: [
      {
        taskId: 'b2-writing-essay-0001',
        answers: {},
        plays: 0,
        text: 'Essay',
        medium: 'typed',
        grading: { status: 'graded', marks: { accuracy: 8 }, source: 'parsed', gradedAt: 3 },
      },
    ],
  };
  await v2.open();
  await v2.table('settings').put(settings);
  await v2.table('attempts').put(writing);
  v2.close();

  const db = new MrtIAcherDB(name);
  try {
    await db.open();
    expect(db.verno).toBe(3);
    expect(await db.settings.get('singleton')).toEqual(settings);
    expect(await db.attempts.toArray()).toEqual([writing]);
    expect(await db.recordings.count()).toBe(0);
    const repos = createDexieRepositories(db);
    expect(await repos.attempts.get('w1')).toEqual(writing);
    expect(await repos.settings.get()).toEqual({
      uiLanguage: 'es',
      targetLevel: 'B2',
      transcription: false,
    });
  } finally {
    db.close();
    await Dexie.delete(name);
  }
});
