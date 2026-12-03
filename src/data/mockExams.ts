import { isLevel, type Level } from '../domain/types';

export type MockStatus = 'written' | 'oral-pending' | 'oral' | 'completed' | 'abandoned';
export type MockActivity = 'reading' | 'listening' | 'writing' | 'speaking';

export interface MockStep {
  activity: MockActivity;
  /** The attempt that carries this step's tasks (set when the step starts). */
  attemptId?: string;
  /** The learner skipped this step (e.g. no speaking partner available). */
  absent?: boolean;
}

export interface MockExam {
  id: string;
  level: Level;
  startedAt: number; // epoch ms
  status: MockStatus;
  steps: MockStep[];
  /** Index into `steps` of the step in progress. */
  current: number;
  finishedAt?: number; // epoch ms
}

/** Order of the steps of a mock exam. */
export const MOCK_STEPS: readonly MockActivity[] = ['reading', 'listening', 'writing', 'speaking'];

export interface MockExamRepository {
  /** Upsert. Rejects an invalid mock exam. */
  save(mock: MockExam): Promise<void>;
  get(id: string): Promise<MockExam | undefined>;
  /** A mock exam whose status is neither `completed` nor `abandoned`. */
  getOpen(): Promise<MockExam | undefined>;
  /** Newest first (by startedAt); only the given level when one is passed. */
  listRecent(limit: number, level?: Level): Promise<MockExam[]>;
}

const STATUSES: readonly string[] = ['written', 'oral-pending', 'oral', 'completed', 'abandoned'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizeStep(raw: unknown): MockStep | undefined {
  if (!isRecord(raw)) return undefined;
  const { activity, attemptId, absent } = raw;
  if (typeof activity !== 'string' || !MOCK_STEPS.some((a) => a === activity)) return undefined;
  if (attemptId !== undefined && typeof attemptId !== 'string') return undefined;
  if (absent !== undefined && typeof absent !== 'boolean') return undefined;
  return {
    activity: activity as MockActivity,
    ...(attemptId !== undefined ? { attemptId } : {}),
    ...(absent !== undefined ? { absent } : {}),
  };
}

/** Returns a clean copy, or undefined for a corrupt row (ignored by the repositories). */
export function sanitizeMockExam(raw: unknown): MockExam | undefined {
  if (!isRecord(raw)) return undefined;
  if (
    typeof raw.id !== 'string' ||
    !isLevel(raw.level) ||
    !isFiniteNumber(raw.startedAt) ||
    typeof raw.status !== 'string' ||
    !STATUSES.includes(raw.status) ||
    !Array.isArray(raw.steps) ||
    !isFiniteNumber(raw.current) ||
    (raw.finishedAt !== undefined && !isFiniteNumber(raw.finishedAt))
  ) {
    return undefined;
  }
  const steps: MockStep[] = [];
  for (const rawStep of raw.steps) {
    const step = sanitizeStep(rawStep);
    if (!step) return undefined;
    steps.push(step);
  }
  if (!Number.isInteger(raw.current) || raw.current < 0 || raw.current >= steps.length) {
    return undefined;
  }
  return {
    id: raw.id,
    level: raw.level,
    startedAt: raw.startedAt,
    status: raw.status as MockStatus,
    steps,
    current: raw.current,
    ...(raw.finishedAt !== undefined ? { finishedAt: raw.finishedAt } : {}),
  };
}

export function isOpenMock(mock: MockExam): boolean {
  return mock.status !== 'completed' && mock.status !== 'abandoned';
}

/** Shared by both implementations: newest first by startedAt. */
export function newestMocks(mocks: MockExam[], limit: number): MockExam[] {
  return [...mocks].sort((a, b) => b.startedAt - a.startedAt).slice(0, Math.max(0, limit));
}
