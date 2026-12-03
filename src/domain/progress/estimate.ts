import type { Attempt } from '../../data/attempts';
import { computeExamResult, type ActivityMark, type ExamResult } from '../scoring';
import type { Activity, Level } from '../types';
import { endedAt, latestMediation, sectionMark, type MarkContext } from './marks';

const SECTION_ACTIVITIES = ['reading', 'listening', 'writing', 'speaking'] as const;

export interface Estimate {
  result: ExamResult;
  /** Activities whose mark comes from an older section while a newer one waits for marks. */
  newerPending: Partial<Record<Activity, boolean>>;
  /**
   * Activities never practised at the level: no section attempt (for mediation, a half without a
   * mark and without any completed attempt that has its task). Their mark is `'pending'`, as before, so the outcome does not
   * change; this only tells them apart from marks waiting to be entered.
   */
  untried: Partial<Record<Activity, true>>;
}

/** True when a completed attempt has a task of the given mediation half. */
function hasMediationTask(
  attempt: Attempt,
  ctx: MarkContext,
  part: 'coproduction' | 'oral-mediation',
): boolean {
  return (
    attempt.status === 'completed' &&
    attempt.tasks.some((entry) => ctx.criteriaOf(entry.taskId)?.part === part)
  );
}

/**
 * Estimated result: per activity the newest section attempt that is fully marked (flagging a newer
 * one still waiting for marks); mediation as in the Mediation page. No section yet → pending (and
 * untried).
 */
export function estimatedResult(
  attempts: readonly Attempt[],
  level: Level,
  ctx: MarkContext,
): Estimate {
  const ofLevel = attempts.filter((a) => a.level === level);
  const newestFirst = [...ofLevel].sort((a, b) => endedAt(b) - endedAt(a));
  const marks = {} as Record<Activity, ActivityMark>;
  const newerPending: Partial<Record<Activity, boolean>> = {};
  const untried: Partial<Record<Activity, true>> = {};
  for (const activity of SECTION_ACTIVITIES) {
    marks[activity] = 'pending';
    // Walking newest to oldest: a pending attempt seen before the first marked one is newer than
    // it. With no marked section at all the activity is just pending, with no "newer" warning.
    let sawPending = false;
    let tried = false;
    for (const attempt of newestFirst) {
      if (attempt.activity !== activity) continue;
      const mark = sectionMark(attempt, ctx);
      if (mark === undefined) continue;
      tried = true;
      if (mark === 'pending') {
        sawPending = true;
        continue;
      }
      marks[activity] = mark;
      if (sawPending) newerPending[activity] = true;
      break;
    }
    if (!tried) untried[activity] = true;
  }
  const mediation = latestMediation(ofLevel, ctx);
  marks.mediation = mediation.mark;
  // Mediation needs both halves: it is untried while a missing half was never practised.
  const neverDone = (part: 'coproduction' | 'oral-mediation') =>
    !ofLevel.some((a) => hasMediationTask(a, ctx, part));
  if (
    mediation.mark === 'pending' &&
    ((mediation.written === undefined && neverDone('coproduction')) ||
      (mediation.oral === undefined && neverDone('oral-mediation')))
  ) {
    untried.mediation = true;
  }
  return { result: computeExamResult(marks, ctx.spec.passRule), newerPending, untried };
}
