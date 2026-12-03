import { mergeBackup } from '../../domain/backup/merge';
import type { ReviewLog, VocabCard } from '../../domain/vocab/types';
import { sanitizeAttempt, type Attempt } from '../attempts';
import type { BackupData, BackupRepository } from '../backup/format';
import { sanitizeMockExam, type MockExam } from '../mockExams';
import { sanitizeSettings, type Settings } from '../settings';
import {
  compareById,
  requireValid,
  sanitizeOwnWord,
  sanitizeReviewLog,
  sanitizeVocabCard,
  type OwnWord,
} from '../vocab';
import type { MemoryVocabStore } from './vocabRepository';

/** All the state of the memory repositories, shared so that the backup can read and write it. */
export interface MemoryState {
  settings: Settings;
  attempts: Map<string, Attempt>;
  mockExams: Map<string, MockExam>;
  vocab: MemoryVocabStore;
}

function sorted<T extends { id: string }>(rows: Iterable<T>): T[] {
  return [...rows].sort(compareById).map((row) => structuredClone(row));
}

function validRows<T extends { id: string }>(
  rows: T[],
  sanitize: (raw: unknown) => T | undefined,
  what: string,
): T[] {
  return rows.map((row) => requireValid(row, sanitize, what));
}

function putAll<T extends { id: string }>(map: Map<string, T>, rows: T[]): void {
  for (const row of rows) map.set(row.id, row);
}

export function createMemoryBackupRepository(state: MemoryState): BackupRepository {
  const exportData = (): BackupData => ({
    settings: structuredClone(state.settings),
    // Attempts are not validated on save in memory: skip invalid ones, as Dexie skips corrupt rows.
    attempts: sorted([...state.attempts.values()].flatMap((row) => sanitizeAttempt(row) ?? [])),
    mockExams: sorted(state.mockExams.values()),
    vocabCards: sorted(state.vocab.cards.values()),
    ownWords: sorted(state.vocab.words.values()),
    reviewLogs: sorted(state.vocab.logs.values()),
  });
  return {
    exportData: () => Promise.resolve(exportData()),
    importData: (incoming) =>
      new Promise((resolve) => {
        const { merged, summary } = mergeBackup(exportData(), incoming);
        // Validate every row before touching any map: a throw here leaves everything as it was,
        // and the writes below are synchronous, so the import is all or nothing.
        const attempts = validRows(merged.attempts, sanitizeAttempt, 'attempt');
        const mockExams = validRows(merged.mockExams, sanitizeMockExam, 'mock exam');
        const cards: VocabCard[] = validRows(merged.vocabCards, sanitizeVocabCard, 'card');
        const words: OwnWord[] = validRows(merged.ownWords, sanitizeOwnWord, 'own word');
        const logs: ReviewLog[] = validRows(merged.reviewLogs, sanitizeReviewLog, 'review log');
        state.settings = sanitizeSettings(merged.settings);
        putAll(state.attempts, attempts);
        putAll(state.mockExams, mockExams);
        putAll(state.vocab.cards, cards);
        putAll(state.vocab.words, words);
        putAll(state.vocab.logs, logs);
        resolve(summary);
      }),
  };
}
