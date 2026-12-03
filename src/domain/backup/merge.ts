import type { Attempt, AttemptStatus } from '../../data/attempts';
import type { BackupData, BackupTable, MergeSummary } from '../../data/backup/format';
import type { MockExam, MockStatus } from '../../data/mockExams';
import { sanitizeSettings, type Settings } from '../../data/settings';
import type { OwnWord } from '../../data/vocab';
import { LEVELS, type Level } from '../types';
import type { ReviewLog, VocabCard } from '../vocab/types';

/**
 * Compares two rows of the same id: positive when `incoming` should replace `local`, otherwise
 * (zero included) the local row is kept.
 */
type Compare<T> = (incoming: T, local: T) => number;

/** Compares tuples of numbers lexicographically (missing values count as -Infinity). */
function compareKeys(a: (number | undefined)[], b: (number | undefined)[]): number {
  for (let i = 0; i < a.length; i += 1) {
    const diff = (a[i] ?? -Infinity) - (b[i] ?? -Infinity);
    if (diff !== 0 && !Number.isNaN(diff)) return diff;
  }
  return 0;
}

const ATTEMPT_RANK: Record<AttemptStatus, number> = {
  'in-progress': 0,
  abandoned: 1,
  completed: 2,
};

/** An abandoned mock exam never comes back to life; a completed one beats an abandoned one. */
const MOCK_RANK: Record<MockStatus, number> = {
  written: 0,
  'oral-pending': 1,
  oral: 2,
  abandoned: 3,
  completed: 4,
};

/** Latest correction time over the attempt's tasks, if any was graded. */
function gradedAt(attempt: Attempt): number | undefined {
  let latest: number | undefined;
  for (const task of attempt.tasks) {
    const time = task.grading?.gradedAt;
    if (time !== undefined && (latest === undefined || time > latest)) latest = time;
  }
  return latest;
}

const compareAttempts: Compare<Attempt> = (incoming, local) =>
  compareKeys(
    [ATTEMPT_RANK[incoming.status], gradedAt(incoming), incoming.finishedAt],
    [ATTEMPT_RANK[local.status], gradedAt(local), local.finishedAt],
  );

const compareMocks: Compare<MockExam> = (incoming, local) =>
  compareKeys(
    [MOCK_RANK[incoming.status], incoming.current, incoming.finishedAt, incoming.startedAt],
    [MOCK_RANK[local.status], local.current, local.finishedAt, local.startedAt],
  );

const compareCards: Compare<VocabCard> = (incoming, local) =>
  compareKeys(
    [incoming.fsrs.lastReview, incoming.fsrs.reps],
    [local.fsrs.lastReview, local.fsrs.reps],
  );

const compareOwnWords: Compare<OwnWord> = (incoming, local) => incoming.createdAt - local.createdAt;

/** Review logs are append-only: the union keeps the local copy of a shared id. */
const keepLocal: Compare<ReviewLog> = () => 0;

/** Deep equality for JSON-like data; keys whose value is undefined count as absent. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  }
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = (r: Record<string, unknown>) => Object.keys(r).filter((k) => r[k] !== undefined);
  const ka = keys(ra);
  return ka.length === keys(rb).length && ka.every((k) => sameValue(ra[k], rb[k]));
}

/** Local rows (replaced where the incoming one wins), then the rows that are only in the file. */
function mergeRows<T extends { id: string }>(local: T[], incoming: T[], compare: Compare<T>): T[] {
  const byId = new Map(incoming.map((row) => [row.id, row]));
  const merged = local.map((row) => {
    const other = byId.get(row.id);
    return other && compare(other, row) > 0 ? other : row;
  });
  const localIds = new Set(local.map((row) => row.id));
  return [...merged, ...incoming.filter((row) => !localIds.has(row.id))];
}

function mergeSettings(local: Settings, incoming: Settings): Settings {
  const activeTopics: Partial<Record<Level, string[]>> = {};
  for (const level of LEVELS) {
    const mine = local.vocab.activeTopics[level];
    const theirs = incoming.vocab.activeTopics[level];
    if (mine === undefined && theirs === undefined) continue;
    activeTopics[level] = [...new Set([...(mine ?? []), ...(theirs ?? [])])];
  }
  // Personal fields only fill what is empty here; invalid values in the file are dropped.
  const theirs = sanitizeSettings(incoming);
  const personal: Pick<Settings, 'displayName' | 'examDate'> = {};
  const displayName = local.displayName ?? theirs.displayName;
  const examDate = local.examDate ?? theirs.examDate;
  if (displayName !== undefined) personal.displayName = displayName;
  if (examDate !== undefined) personal.examDate = examDate;
  return { ...local, ...personal, vocab: { ...local.vocab, activeTopics } };
}

const isOpen = (mock: MockExam) => mock.status !== 'completed' && mock.status !== 'abandoned';

/**
 * Keeps the "at most one open mock exam" invariant after a merge: the newest open one (by
 * startedAt, ties by id) stays open; the others are abandoned together with their sections in
 * progress, as abandoning by hand does. `finishedAt` is left as it was (the merge stays pure).
 */
function closeExtraOpenMocks(
  mocks: MockExam[],
  attempts: Attempt[],
): { mocks: MockExam[]; attempts: Attempt[]; closed: Set<string> } {
  const open = mocks
    .filter(isOpen)
    .sort((a, b) => b.startedAt - a.startedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  if (open.length <= 1) return { mocks, attempts, closed: new Set() };
  const closed = new Set(open.slice(1).map((mock) => mock.id));
  return {
    closed,
    mocks: mocks.map((mock) =>
      closed.has(mock.id) ? { ...mock, status: 'abandoned' satisfies MockStatus } : mock,
    ),
    attempts: attempts.map((attempt) =>
      attempt.status === 'in-progress' &&
      attempt.mockExamId !== undefined &&
      closed.has(attempt.mockExamId)
        ? { ...attempt, status: 'abandoned' satisfies AttemptStatus }
        : attempt,
    ),
  };
}

/**
 * Keeps at most one loose (not part of a mock exam) attempt in progress per activity: the local
 * one stays (the newest local one if there were several), or the newest one when none is local;
 * the others are abandoned. `finishedAt` is left as it was.
 */
function closeExtraLooseAttempts(attempts: Attempt[], local: Attempt[]): Attempt[] {
  const localOpen = new Set(
    local.filter((a) => a.status === 'in-progress' && a.mockExamId === undefined).map((a) => a.id),
  );
  const rank = (a: Attempt) => [localOpen.has(a.id) ? 1 : 0, a.startedAt];
  const keep = new Map<Attempt['activity'], Attempt>();
  for (const attempt of attempts) {
    if (attempt.status !== 'in-progress' || attempt.mockExamId !== undefined) continue;
    const best = keep.get(attempt.activity);
    const diff = best === undefined ? 1 : compareKeys(rank(attempt), rank(best));
    // ties by id, so the result does not depend on the order of the rows
    if (diff > 0 || (diff === 0 && best !== undefined && attempt.id > best.id)) {
      keep.set(attempt.activity, attempt);
    }
  }
  return attempts.map((attempt) =>
    attempt.status === 'in-progress' &&
    attempt.mockExamId === undefined &&
    keep.get(attempt.activity)?.id !== attempt.id
      ? { ...attempt, status: 'abandoned' satisfies AttemptStatus }
      : attempt,
  );
}

function countRows<T extends { id: string }>(
  local: T[],
  merged: T[],
): { added: number; updated: number } {
  const byId = new Map(local.map((row) => [row.id, row]));
  let added = 0;
  let updated = 0;
  for (const row of merged) {
    const before = byId.get(row.id);
    if (before === undefined) added += 1;
    else if (!sameValue(before, row)) updated += 1;
  }
  return { added, updated };
}

/**
 * Merges a backup into the local data (spec §7.4). Pure: the inputs are not modified. Nothing is
 * ever removed (there is no record of deletions), so the result is a superset of both sides; a
 * row present on both sides keeps the local version unless the incoming one wins by its type's
 * rule. The summary compares values, so merging the result again with the same file is 0/0.
 */
export function mergeBackup(
  local: BackupData,
  incoming: BackupData,
): { merged: BackupData; summary: MergeSummary } {
  const closed = closeExtraOpenMocks(
    mergeRows(local.mockExams, incoming.mockExams, compareMocks),
    mergeRows(local.attempts, incoming.attempts, compareAttempts),
  );
  const localOpenMocks = new Set(local.mockExams.filter(isOpen).map((mock) => mock.id));
  const closedLocalMocks = [...closed.closed].filter((id) => localOpenMocks.has(id));
  const merged: BackupData = {
    settings: mergeSettings(local.settings, incoming.settings),
    attempts: closeExtraLooseAttempts(closed.attempts, local.attempts),
    mockExams: closed.mocks,
    vocabCards: mergeRows(local.vocabCards, incoming.vocabCards, compareCards),
    ownWords: mergeRows(local.ownWords, incoming.ownWords, compareOwnWords),
    reviewLogs: mergeRows(local.reviewLogs, incoming.reviewLogs, keepLocal),
  };
  const rows = {
    attempts: countRows(local.attempts, merged.attempts),
    mockExams: countRows(local.mockExams, merged.mockExams),
    vocabCards: countRows(local.vocabCards, merged.vocabCards),
    ownWords: countRows(local.ownWords, merged.ownWords),
    reviewLogs: countRows(local.reviewLogs, merged.reviewLogs),
  };
  const pick = (key: 'added' | 'updated'): Record<BackupTable, number> => ({
    settings: key === 'updated' && !sameValue(local.settings, merged.settings) ? 1 : 0,
    attempts: rows.attempts[key],
    mockExams: rows.mockExams[key],
    vocabCards: rows.vocabCards[key],
    ownWords: rows.ownWords[key],
    reviewLogs: rows.reviewLogs[key],
  });
  return {
    merged: structuredClone(merged),
    summary: { added: pick('added'), updated: pick('updated'), closedLocalMocks },
  };
}
