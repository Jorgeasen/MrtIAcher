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
    expect(db.verno).toBe(5);
    expect(await db.settings.get('singleton')).toEqual({
      id: 'singleton',
      uiLanguage: 'es',
      targetLevel: 'B2',
    });
    expect(await db.attempts.count()).toBe(0);
    expect(await db.recordings.count()).toBe(0);
    expect(await db.vocabCards.count()).toBe(0);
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

it('opens a version(2) database with attempts and settings in the latest with everything unchanged', async () => {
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
    expect(db.verno).toBe(5);
    expect(await db.settings.get('singleton')).toEqual(settings);
    expect(await db.attempts.toArray()).toEqual([writing]);
    expect(await db.recordings.count()).toBe(0);
    const repos = createDexieRepositories(db);
    expect(await repos.attempts.get('w1')).toEqual(writing);
    expect(await repos.settings.get()).toEqual({
      uiLanguage: 'es',
      targetLevel: 'B2',
      transcription: false,
      vocab: { newPerDay: 10, activeTopics: {} },
    });
  } finally {
    db.close();
    await Dexie.delete(name);
  }
});

it('opens a version(3) database in the latest keeping attempts, settings and recordings', async () => {
  const name = `mrtiacher-migration-${Math.random().toString(36).slice(2)}`;
  const v3 = new Dexie(name);
  v3.version(1).stores({ settings: 'id' });
  v3.version(2).stores({
    settings: 'id',
    attempts: '&id, activity, status, startedAt, [activity+status]',
  });
  v3.version(3).stores({
    settings: 'id',
    attempts: '&id, activity, status, startedAt, [activity+status]',
    recordings: '&id, attemptId, createdAt',
  });
  const settings = {
    id: 'singleton',
    uiLanguage: 'es',
    targetLevel: 'B2',
    transcription: true,
    speakingCapture: 'both',
  };
  const attempt = {
    id: 's1',
    mode: 'task',
    level: 'B2',
    activity: 'speaking',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: [{ taskId: 'b2-speaking-monologue-0001', answers: {}, plays: 0 }],
  };
  const recording = {
    id: 'rec1',
    attemptId: 's1',
    createdAt: 3,
    mimeType: 'audio/webm',
    durationMs: 1500,
    data: new Uint8Array([9, 8, 7]).buffer,
  };
  await v3.open();
  await v3.table('settings').put(settings);
  await v3.table('attempts').put(attempt);
  await v3.table('recordings').put(recording);
  v3.close();

  const db = new MrtIAcherDB(name);
  try {
    await db.open();
    expect(db.verno).toBe(5);
    expect(await db.settings.get('singleton')).toEqual(settings);
    expect(await db.attempts.toArray()).toEqual([attempt]);
    const stored = await db.recordings.get('rec1');
    expect({ ...stored, data: undefined }).toEqual({ ...recording, data: undefined });
    expect([...new Uint8Array(stored!.data)]).toEqual([9, 8, 7]);
    expect(await db.vocabCards.count()).toBe(0);
    expect(await db.ownWords.count()).toBe(0);
    expect(await db.reviewLogs.count()).toBe(0);
    const repos = createDexieRepositories(db);
    expect(await repos.settings.get()).toEqual({
      uiLanguage: 'es',
      targetLevel: 'B2',
      transcription: true,
      speakingCapture: 'both',
      vocab: { newPerDay: 10, activeTopics: {} },
    });
    expect(await repos.vocab.listCards()).toEqual([]);
  } finally {
    db.close();
    await Dexie.delete(name);
  }
});

it('opens a version(4) database in v5 keeping everything and adding an empty mockExams table', async () => {
  const name = `mrtiacher-migration-${Math.random().toString(36).slice(2)}`;
  const v4 = new Dexie(name);
  v4.version(1).stores({ settings: 'id' });
  v4.version(2).stores({
    settings: 'id',
    attempts: '&id, activity, status, startedAt, [activity+status]',
  });
  v4.version(3).stores({
    settings: 'id',
    attempts: '&id, activity, status, startedAt, [activity+status]',
    recordings: '&id, attemptId, createdAt',
  });
  v4.version(4).stores({
    settings: 'id',
    attempts: '&id, activity, status, startedAt, [activity+status]',
    recordings: '&id, attemptId, createdAt',
    vocabCards: '&id, wordId, fsrs.due',
    ownWords: '&id',
    reviewLogs: '&id, cardId, wordId, reviewedAt',
  });
  const settings = {
    id: 'singleton',
    uiLanguage: 'es',
    targetLevel: 'B2',
    transcription: true,
    speakingCapture: 'both',
    vocab: { newPerDay: 7, activeTopics: {} },
  };
  const attempt = {
    id: 'a1',
    mode: 'task',
    level: 'B1',
    activity: 'reading',
    status: 'in-progress',
    startedAt: 1,
    tasks: [{ taskId: 'b1-reading-matching-0001', answers: {}, plays: 0 }],
  };
  const recording = {
    id: 'rec1',
    attemptId: 'a1',
    createdAt: 3,
    mimeType: 'audio/webm',
    durationMs: 1500,
    data: new Uint8Array([1, 2]).buffer,
  };
  const card = {
    id: 'c1',
    wordId: 'b1-word-0001',
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    createdAt: 5,
    fsrs: {
      due: 10,
      stability: 0,
      difficulty: 0,
      elapsedDays: 0,
      scheduledDays: 0,
      learningSteps: 0,
      reps: 0,
      lapses: 0,
      state: 0,
    },
  };
  const word = {
    id: 'own-w1',
    level: 'B1',
    word: 'cosy',
    translation: 'acogedor',
    createdFrom: { activity: 'reading', taskId: 'b1-reading-matching-0001' },
    createdAt: 6,
  };
  const log = {
    id: 'l1',
    cardId: 'c1',
    wordId: 'b1-word-0001',
    kind: 'recognise',
    rating: 3,
    reviewedAt: 7,
  };
  await v4.open();
  await v4.table('settings').put(settings);
  await v4.table('attempts').put(attempt);
  await v4.table('recordings').put(recording);
  await v4.table('vocabCards').put(card);
  await v4.table('ownWords').put(word);
  await v4.table('reviewLogs').put(log);
  v4.close();

  const db = new MrtIAcherDB(name);
  try {
    await db.open();
    expect(db.verno).toBe(5);
    expect(await db.settings.get('singleton')).toEqual(settings);
    expect(await db.attempts.toArray()).toEqual([attempt]);
    const stored = await db.recordings.get('rec1');
    expect([...new Uint8Array(stored!.data)]).toEqual([1, 2]);
    expect(await db.vocabCards.toArray()).toEqual([card]);
    expect(await db.ownWords.toArray()).toEqual([word]);
    expect(await db.reviewLogs.toArray()).toEqual([log]);
    expect(await db.mockExams.count()).toBe(0);
    const repos = createDexieRepositories(db);
    expect(await repos.mockExams.getOpen()).toBeUndefined();
    expect((await repos.attempts.getInProgress('reading'))?.id).toBe('a1');
  } finally {
    db.close();
    await Dexie.delete(name);
  }
});
