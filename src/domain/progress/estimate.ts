import type { Attempt } from '../../data/attempts';
import { computeExamResult, type ActivityMark, type ExamResult } from '../scoring';
import type { Activity, Level } from '../types';
import { endedAt, latestMediation, sectionMark, type MarkContext } from './marks';

const SECTION_ACTIVITIES = ['reading', 'listening', 'writing', 'speaking'] as const;

/**
 * Estimated result: per activity the newest section attempt that is fully marked (flagging a newer
 * one still waiting for marks); mediation as in the Mediation page. No section yet → pending.
 */
export function estimatedResult(
  attempts: readonly Attempt[],
  level: Level,
  ctx: MarkContext,
): { result: ExamResult; newerPending: Partial<Record<Activity, boolean>> } {
  const ofLevel = attempts.filter((a) => a.level === level);
  const newestFirst = [...ofLevel].sort((a, b) => endedAt(b) - endedAt(a));
  const marks = {} as Record<Activity, ActivityMark>;
  const newerPending: Partial<Record<Activity, boolean>> = {};
  for (const activity of SECTION_ACTIVITIES) {
    marks[activity] = 'pending';
    // Walking newest to oldest: a pending attempt seen before the first marked one is newer than
    // it. With no marked section at all the activity is just pending, with no "newer" warning.
    let sawPending = false;
    for (const attempt of newestFirst) {
      if (attempt.activity !== activity) continue;
      const mark = sectionMark(attempt, ctx);
      if (mark === undefined) continue;
      if (mark === 'pending') {
        sawPending = true;
        continue;
      }
      marks[activity] = mark;
      if (sawPending) newerPending[activity] = true;
      break;
    }
  }
  marks.mediation = latestMediation(ofLevel, ctx).mark;
  return { result: computeExamResult(marks, ctx.spec.passRule), newerPending };
}
