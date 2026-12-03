import type { Answers, TaskScore } from '../domain/taskScoring';
import { FEEDBACK_MAX, isBand, isCriterionId, type ExternalGrading } from '../domain/grading';
import type { SpeakingMetrics } from '../domain/speakingMetrics';
import { isLevel, type Level, type ObjectiveActivity } from '../domain/types';

export type AttemptActivity = ObjectiveActivity | 'writing' | 'speaking';
export type AttemptMode = 'task' | 'section';
export type AttemptStatus = 'in-progress' | 'completed' | 'abandoned';

export interface TaskAttempt {
  taskId: string;
  answers: Answers;
  plays: number;
  score?: TaskScore;
  /** Writing: the learner's answer and how it was produced. */
  text?: string;
  medium?: 'typed' | 'paper';
  /** Writing and speaking: correction done outside the app (or self-assessed). */
  grading?: ExternalGrading;
  /** Speaking: the recording kept on the device (RecordingRepository id). */
  recordingId?: string;
  transcript?: string;
  metrics?: SpeakingMetrics;
  notes?: string;
}

export interface Attempt {
  id: string;
  mode: AttemptMode;
  level: Level;
  activity: AttemptActivity;
  status: AttemptStatus;
  startedAt: number;
  deadlineAt?: number;
  finishedAt?: number; // epoch ms
  tasks: TaskAttempt[];
  sectionMark?: number;
  timedOut?: boolean;
  /** Set when the attempt is a step of a mock exam (MockExamRepository id). */
  mockExamId?: string;
}

export interface AttemptRepository {
  /** Upsert. */
  save(attempt: Attempt): Promise<void>;
  get(id: string): Promise<Attempt | undefined>;
  /** In-progress attempt of the activity that is not part of a mock exam. */
  getInProgress(activity: AttemptActivity): Promise<Attempt | undefined>;
  /** In-progress attempt of the activity that belongs to the given mock exam. */
  getInProgressForMock(mockExamId: string, activity: AttemptActivity): Promise<Attempt | undefined>;
  /** Completed attempts, newest first (by finishedAt). */
  listRecent(activity: AttemptActivity, limit: number): Promise<Attempt[]>;
  /** Task ids of completed attempts, newest first (index 0 = most recent), without duplicates. */
  recentTaskIds(activity: AttemptActivity, limit?: number): Promise<string[]>;
}

const MODES: readonly string[] = ['task', 'section'];
const STATUSES: readonly string[] = ['in-progress', 'completed', 'abandoned'];
const ACTIVITIES: readonly string[] = ['reading', 'listening', 'writing', 'speaking'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isOptional(value: unknown, check: (v: unknown) => boolean): boolean {
  return value === undefined || check(value);
}

const isString = (value: unknown): value is string => typeof value === 'string';

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every(isString);
}

function isBandRecord(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return Object.entries(value).every(([id, band]) => isCriterionId(id) && isBand(band));
}

function isNonNegativeNumber(value: unknown): boolean {
  return isFiniteNumber(value) && value >= 0;
}

function isSpeakingMetrics(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonNegativeNumber(value.words) &&
    isNonNegativeNumber(value.durationMs) &&
    isNonNegativeNumber(value.wordsPerMinute) &&
    isOptional(value.longPauses, isNonNegativeNumber) &&
    isStringArray(value.connectorsUsed) &&
    isStringArray(value.connectorsMissing)
  );
}

function isExternalGrading(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (value.status !== 'pending' && value.status !== 'graded') return false;
  if (!isBandRecord(value.marks)) return false;
  if (!isOptional(value.suggested, isBandRecord)) return false;
  if (
    !isOptional(value.selfAssessed, (v) => Array.isArray(v) && v.every((id) => isCriterionId(id)))
  ) {
    return false;
  }
  if (value.feedback !== undefined) {
    if (typeof value.feedback !== 'string' || value.feedback.length > FEEDBACK_MAX) return false;
  }
  if (value.source !== undefined && value.source !== 'parsed' && value.source !== 'manual') {
    return false;
  }
  return isOptional(value.gradedAt, isFiniteNumber);
}

function isTaskAttempt(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.taskId === 'string' &&
    isRecord(value.answers) &&
    isFiniteNumber(value.plays) &&
    isOptional(value.text, isString) &&
    (value.medium === undefined || value.medium === 'typed' || value.medium === 'paper') &&
    isOptional(value.grading, isExternalGrading) &&
    isOptional(value.recordingId, isString) &&
    isOptional(value.transcript, isString) &&
    isOptional(value.metrics, isSpeakingMetrics) &&
    isOptional(value.notes, isString)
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
    !isFiniteNumber(raw.startedAt) ||
    !Array.isArray(raw.tasks) ||
    !raw.tasks.every(isTaskAttempt)
  ) {
    return undefined;
  }
  for (const key of ['deadlineAt', 'finishedAt', 'sectionMark'] as const) {
    if (!isOptional(raw[key], isFiniteNumber)) return undefined;
  }
  if (raw.timedOut !== undefined && typeof raw.timedOut !== 'boolean') return undefined;
  if (!isOptional(raw.mockExamId, isString)) return undefined;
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
