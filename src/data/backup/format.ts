import { z } from 'zod';
import type { ReviewLog, VocabCard } from '../../domain/vocab/types';
import { sanitizeAttempt, type Attempt } from '../attempts';
import { sanitizeMockExam, type MockExam } from '../mockExams';
import { sanitizeSettings, type Settings } from '../settings';
import { sanitizeOwnWord, sanitizeReviewLog, sanitizeVocabCard, type OwnWord } from '../vocab';

/** Everything a backup carries (recordings are not exported). */
export interface BackupData {
  settings: Settings;
  attempts: Attempt[];
  mockExams: MockExam[];
  vocabCards: VocabCard[];
  ownWords: OwnWord[];
  reviewLogs: ReviewLog[];
}

export type BackupTable = keyof BackupData;

export const BACKUP_TABLES: readonly BackupTable[] = [
  'settings',
  'attempts',
  'mockExams',
  'vocabCards',
  'ownWords',
  'reviewLogs',
];

export const BACKUP_APP = 'mrtiacher';
export const BACKUP_FORMAT = 1;

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: typeof BACKUP_FORMAT;
  exportedAt: number; // epoch ms
  data: BackupData;
}

export type BackupParseError = 'invalid-json' | 'not-mrtiacher' | 'unknown-format' | 'invalid-data';

export type BackupParseResult =
  { ok: true; file: BackupFile } | { ok: false; error: BackupParseError };

/** Per-type counts of what an import adds (new ids) and updates (existing ids that change). */
export interface MergeSummary {
  added: Record<BackupTable, number>;
  updated: Record<BackupTable, number>;
  /** Ids of the mock exams open on this device that the import abandons (only one stays open). */
  closedLocalMocks: string[];
}

/** Reads and writes all the progress at once (export / import). */
export interface BackupRepository {
  /** Every valid row of every exported table (corrupt stored rows are skipped). */
  exportData(): Promise<BackupData>;
  /**
   * Reads the local data, merges `incoming` into it (mergeBackup) and writes the result, all in
   * one transaction: if any write fails, nothing changes. Only upserts: nothing is ever deleted.
   * Returns the summary of what was actually applied.
   */
  importData(incoming: BackupData): Promise<MergeSummary>;
}

const envelopeSchema = z.object({
  exportedAt: z.number(),
  data: z.object({
    settings: z.record(z.string(), z.unknown()),
    attempts: z.array(z.unknown()),
    mockExams: z.array(z.unknown()),
    vocabCards: z.array(z.unknown()),
    ownWords: z.array(z.unknown()),
    reviewLogs: z.array(z.unknown()),
  }),
});

/** Sanitizes every row; undefined if any row is corrupt or two rows share an id. */
function sanitizeRows<T extends { id: string }>(
  rows: unknown[],
  sanitize: (raw: unknown) => T | undefined,
): T[] | undefined {
  const clean: T[] = [];
  const ids = new Set<string>();
  for (const row of rows) {
    const value = sanitize(row);
    if (!value || ids.has(value.id)) return undefined;
    ids.add(value.id);
    clean.push(value);
  }
  return clean;
}

/**
 * Validates a backup file. All or nothing: a single corrupt row (or a duplicate id) rejects the
 * whole file with `invalid-data` instead of importing the rest, so that a damaged file never
 * changes anything (spec §4). Every row goes through the same sanitizers as the database.
 */
export function parseBackup(text: string): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'invalid-json' };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'not-mrtiacher' };
  }
  const record = raw as Record<string, unknown>;
  if (record.app !== BACKUP_APP) return { ok: false, error: 'not-mrtiacher' };
  if (record.format !== BACKUP_FORMAT) return { ok: false, error: 'unknown-format' };
  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) return { ok: false, error: 'invalid-data' };
  const { data } = envelope.data;
  const attempts = sanitizeRows(data.attempts, sanitizeAttempt);
  const mockExams = sanitizeRows(data.mockExams, sanitizeMockExam);
  const vocabCards = sanitizeRows(data.vocabCards, sanitizeVocabCard);
  const ownWords = sanitizeRows(data.ownWords, sanitizeOwnWord);
  const reviewLogs = sanitizeRows(data.reviewLogs, sanitizeReviewLog);
  if (!attempts || !mockExams || !vocabCards || !ownWords || !reviewLogs) {
    return { ok: false, error: 'invalid-data' };
  }
  return {
    ok: true,
    file: {
      app: BACKUP_APP,
      format: BACKUP_FORMAT,
      exportedAt: envelope.data.exportedAt,
      data: {
        settings: sanitizeSettings(data.settings),
        attempts,
        mockExams,
        vocabCards,
        ownWords,
        reviewLogs,
      },
    },
  };
}

export function createBackupFile(data: BackupData, exportedAt: number): BackupFile {
  return { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt, data };
}

/** `mrtiacher-backup-YYYY-MM-DD.json`, with the local date. */
export function backupFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `mrtiacher-backup-${day}.json`;
}
