import type { Attempt, TaskAttempt } from '../../data/attempts';
import { pointsFor, sectionMarkFromPoints, type CriterionId } from '../grading';
import type { PassRule } from '../scoring';
import { mediationActivityMark, speakingSectionMark } from '../speakingScore';

/** The part of the exam a task fills. */
export type TaskPart =
  'monologue' | 'dialogue' | 'oral-mediation' | 'written-production' | 'coproduction';

/** How one task is marked: its part, the criteria of its own text and the mediation ones. */
export interface TaskMarking {
  part: TaskPart;
  /** Criteria of the task itself (/40 in writing, /50 in speaking; empty for oral mediation). */
  own: CriterionId[];
  /** Mediation criteria (/20): of the written coproduction's text, or of the oral mediation. */
  mediation: CriterionId[];
}

/** The slice of the exam spec the marks need (an `ExamSpec` fits). */
export interface MarkSpec {
  passRule: PassRule;
  activities: { writing: { maxRawScore: number } };
}

export interface MarkContext {
  spec: MarkSpec;
  /** `undefined` for a task the content does not know (or is not part of this level). */
  criteriaOf(taskId: string): TaskMarking | undefined;
}

/** Points of a graded task (`undefined` while pending). Self-assessed bands count like any other. */
function gradedPoints(entry: TaskAttempt, criteria: readonly CriterionId[]): number | undefined {
  return entry.grading?.status === 'graded' ? pointsFor(entry.grading, criteria) : undefined;
}

function ownPoints(attempt: Attempt, ctx: MarkContext, part: TaskPart): number | undefined {
  for (const entry of attempt.tasks) {
    const marking = ctx.criteriaOf(entry.taskId);
    if (marking?.part === part) return gradedPoints(entry, marking.own);
  }
  return undefined;
}

/** When the attempt ended (or started, if it has no end); newest first is the order used everywhere. */
export function endedAt(attempt: Attempt): number {
  return attempt.finishedAt ?? attempt.startedAt;
}

/** Mark (0-10) of a completed section attempt, `'pending'` while a task lacks marks; `undefined` if not applicable. */
export function sectionMark(attempt: Attempt, ctx: MarkContext): number | 'pending' | undefined {
  if (attempt.mode !== 'section' || attempt.status !== 'completed') return undefined;
  const { spec } = ctx;
  switch (attempt.activity) {
    case 'reading':
    case 'listening':
      return attempt.sectionMark;
    case 'writing': {
      if (attempt.tasks.length === 0) return 'pending';
      const points = attempt.tasks.map((entry) => {
        const marking = ctx.criteriaOf(entry.taskId);
        return marking ? gradedPoints(entry, marking.own) : undefined;
      });
      return sectionMarkFromPoints(points, spec.activities.writing.maxRawScore, spec.passRule);
    }
    case 'speaking':
      return speakingSectionMark(
        [ownPoints(attempt, ctx, 'monologue'), ownPoints(attempt, ctx, 'dialogue')],
        spec.passRule,
      );
  }
}

/** Mediation points /20 in one attempt for a part (`coproduction` or `oral-mediation`). */
export function mediationPoints(
  attempt: Attempt,
  ctx: MarkContext,
  part: 'coproduction' | 'oral-mediation',
): number | undefined {
  for (const entry of attempt.tasks) {
    const marking = ctx.criteriaOf(entry.taskId);
    if (marking?.part !== part) continue;
    const points = gradedPoints(entry, marking.mediation);
    if (points !== undefined) return points;
  }
  return undefined;
}

/**
 * Newest graded oral and written mediation (any completed attempt, practice included) and the
 * activity mark they make together. Shared by the Mediation page and the progress estimate.
 */
export function latestMediation(
  attempts: readonly Attempt[],
  ctx: MarkContext,
): { oral?: number; written?: number; mark: number | 'pending' } {
  const newestFirst = attempts
    .filter((a) => a.status === 'completed')
    .sort((a, b) => endedAt(b) - endedAt(a));
  let oral: number | undefined;
  let written: number | undefined;
  for (const attempt of newestFirst) {
    if (oral === undefined && attempt.activity === 'speaking') {
      oral = mediationPoints(attempt, ctx, 'oral-mediation');
    }
    if (written === undefined && attempt.activity === 'writing') {
      written = mediationPoints(attempt, ctx, 'coproduction');
    }
    if (oral !== undefined && written !== undefined) break;
  }
  return {
    ...(oral !== undefined ? { oral } : {}),
    ...(written !== undefined ? { written } : {}),
    mark: mediationActivityMark(oral, written, ctx.spec.passRule),
  };
}
