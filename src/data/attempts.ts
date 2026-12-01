import type { Answers, TaskScore } from '../domain/taskScoring';
import { isLevel, type Level, type ObjectiveActivity } from '../domain/types';

export type AttemptMode = 'task' | 'section';
export type AttemptStatus = 'in-progress' | 'completed' | 'abandoned';

export interface TaskAttempt {
  taskId: string;
  answers: Answers;
  plays: number;
  score?: TaskScore;
}

export interface Attempt {
  id: string;
  mode: AttemptMode;
  level: Level;
  activity: ObjectiveActivity;
  status: AttemptStatus;
  startedAt: number;
  deadlineAt?: number;
  finishedAt?: number; // epoch ms
  tasks: TaskAttempt[];
  sectionMark?: number;
  timedOut?: boolean;
}

export interface AttemptRepository {
  /** Upsert. */
  save(attempt: Attempt): Promise<void>;
  get(id: string): Promise<Attempt | undefined>;
  getInProgress(activity: ObjectiveActivity): Promise<Attempt | undefined>;
  /** Completed attempts, newest first (by finishedAt). */
  listRecent(activity: ObjectiveActivity, limit: number): Promise<Attempt[]>;
  /** Task ids of completed attempts, newest first (index 0 = most recent), without duplicates. */
  recentTaskIds(activity: ObjectiveActivity, limit: number): Promise<string[]>;
}

const MODES: readonly string[] = ['task', 'section'];
const STATUSES: readonly string[] = ['in-progress', 'completed', 'abandoned'];
const ACTIVITIES: readonly string[] = ['reading', 'listening'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTaskAttempt(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.taskId === 'string' &&
    isRecord(value.answers) &&
    typeof value.plays === 'number'
  );
}

/** Corrupt rows return undefined and are ignored by the repositories. */
export function sanitizeAttempt(raw: unknown): Attempt | undefined {
  if (!isRecord(raw)) return undefined;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.mode !== 'string' ||
    !MODES.includes(raw.mode) ||
    !isLevel(raw.level) ||
    typeof raw.activity !== 'string' ||
    !ACTIVITIES.includes(raw.activity) ||
    typeof raw.status !== 'string' ||
    !STATUSES.includes(raw.status) ||
    typeof raw.startedAt !== 'number' ||
    !Array.isArray(raw.tasks) ||
    !raw.tasks.every(isTaskAttempt)
  ) {
    return undefined;
  }
  for (const key of ['deadlineAt', 'finishedAt', 'sectionMark'] as const) {
    if (raw[key] !== undefined && typeof raw[key] !== 'number') return undefined;
  }
  if (raw.timedOut !== undefined && typeof raw.timedOut !== 'boolean') return undefined;
  return raw as unknown as Attempt;
}

/** Shared by both implementations: completed attempts, newest first. */
export function newestCompleted(attempts: Attempt[], limit: number): Attempt[] {
  return attempts
    .filter((a) => a.status === 'completed')
    .sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt))
    .slice(0, Math.max(0, limit));
}

/** Newest-first task ids without duplicates (first occurrence wins). */
export function taskIdsNewestFirst(attempts: Attempt[], limit: number): string[] {
  const ids: string[] = [];
  for (const attempt of attempts) {
    for (const task of attempt.tasks) if (!ids.includes(task.taskId)) ids.push(task.taskId);
  }
  return ids.slice(0, Math.max(0, limit));
}
