import { describe, expect, it } from 'vitest';
import { makeAttempt } from '../attemptRepository.contract';
import { makeMockExam } from '../mockExamRepository.contract';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../settings';
import { makeCard, makeLog, makeOwnWord } from '../vocabRepository.contract';
import { backupFileName, createBackupFile, parseBackup, type BackupData } from './format';

function sampleData(): BackupData {
  return {
    settings: {
      ...sanitizeSettings(DEFAULT_SETTINGS),
      vocab: { newPerDay: 12, activeTopics: { B1: ['food'] } },
    },
    attempts: [makeAttempt({ id: 'a1' })],
    mockExams: [makeMockExam({ id: 'm1' })],
    vocabCards: [makeCard({ id: 'c1' })],
    ownWords: [makeOwnWord({ id: 'own-w1' })],
    reviewLogs: [makeLog({ id: 'l1' })],
  };
}

function fileText(overrides: Record<string, unknown> = {}, data: unknown = sampleData()): string {
  return JSON.stringify({ app: 'mrtiacher', format: 1, exportedAt: 1234, data, ...overrides });
}

describe('parseBackup', () => {
  it('rejects broken JSON and an empty file', () => {
    expect(parseBackup('{"app": "mrtiacher",')).toEqual({ ok: false, error: 'invalid-json' });
    expect(parseBackup('')).toEqual({ ok: false, error: 'invalid-json' });
  });

  it('rejects a file from another app, or something that is not an object', () => {
    expect(parseBackup(fileText({ app: 'other' }))).toEqual({ ok: false, error: 'not-mrtiacher' });
    expect(parseBackup('[1, 2]')).toEqual({ ok: false, error: 'not-mrtiacher' });
    expect(parseBackup('null')).toEqual({ ok: false, error: 'not-mrtiacher' });
  });

  it('rejects an unknown format version', () => {
    expect(parseBackup(fileText({ format: 2 }))).toEqual({ ok: false, error: 'unknown-format' });
    expect(parseBackup(fileText({ format: '1' }))).toEqual({ ok: false, error: 'unknown-format' });
  });

  it('rejects the whole file when one attempt row is corrupt', () => {
    const data = {
      ...sampleData(),
      attempts: [makeAttempt({ id: 'ok' }), { id: 'bad', tasks: 3 }],
    };
    expect(parseBackup(fileText({}, data))).toEqual({ ok: false, error: 'invalid-data' });
  });

  it.each([
    ['mockExams', [{ id: 'm', status: 'nope' }]],
    ['vocabCards', [{ ...makeCard({ id: 'c' }), fsrs: { due: 'soon' } }]],
    ['ownWords', [{ ...makeOwnWord({ id: 'own-x' }), id: 'not-own' }]],
    ['reviewLogs', [{ ...makeLog({ id: 'l' }), rating: 9 }]],
    ['settings', 'not an object'],
    ['attempts', 'not a list'],
  ])('rejects the whole file when %s is corrupt', (key, value) => {
    const data = { ...sampleData(), [key]: value };
    expect(parseBackup(fileText({}, data))).toEqual({ ok: false, error: 'invalid-data' });
  });

  it('rejects a missing table, a missing exportedAt and duplicate ids', () => {
    const withoutLogs: Partial<BackupData> = sampleData();
    delete withoutLogs.reviewLogs;
    expect(parseBackup(fileText({}, withoutLogs))).toEqual({ ok: false, error: 'invalid-data' });
    expect(parseBackup(fileText({ exportedAt: 'yesterday' }))).toEqual({
      ok: false,
      error: 'invalid-data',
    });
    const twice = {
      ...sampleData(),
      attempts: [makeAttempt({ id: 'a' }), makeAttempt({ id: 'a' })],
    };
    expect(parseBackup(fileText({}, twice))).toEqual({ ok: false, error: 'invalid-data' });
  });

  it('accepts a valid file and returns sanitized data', () => {
    const result = parseBackup(fileText());
    expect(result).toEqual({
      ok: true,
      file: { app: 'mrtiacher', format: 1, exportedAt: 1234, data: sampleData() },
    });
  });

  it('round-trips a file made by createBackupFile', () => {
    const file = createBackupFile(sampleData(), 99);
    expect(file).toEqual({ app: 'mrtiacher', format: 1, exportedAt: 99, data: sampleData() });
    expect(parseBackup(JSON.stringify(file))).toEqual({ ok: true, file });
  });
});

describe('backupFileName', () => {
  it('uses the local date', () => {
    expect(backupFileName(new Date(2026, 0, 5, 23, 59))).toBe('mrtiacher-backup-2026-01-05.json');
    expect(backupFileName(new Date(2026, 11, 31, 0, 1))).toBe('mrtiacher-backup-2026-12-31.json');
  });
});
