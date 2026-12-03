import type { Attempt } from '../../data/attempts';
import type { MockExam, MockStep } from '../../data/mockExams';
import { computeExamResult, type ActivityMark, type ExamResult } from '../scoring';
import { mediationActivityMark } from '../speakingScore';
import type { Activity } from '../types';
import { mediationPoints, sectionMark, type MarkContext } from './marks';

/** Marks of a mock exam, from the attempts its steps point to. An `absent` step counts as not presented. */
export function mockResult(
  mock: MockExam,
  attempts: readonly Attempt[],
  ctx: MarkContext,
): ExamResult {
  const byId = new Map(attempts.map((a) => [a.id, a]));
  const step = (activity: MockStep['activity']) => mock.steps.find((s) => s.activity === activity);
  const attemptOf = (s: MockStep | undefined) =>
    s?.attemptId !== undefined ? byId.get(s.attemptId) : undefined;

  const completed = (a: Attempt | undefined) => (a?.status === 'completed' ? a : undefined);

  const mark = (activity: MockStep['activity']): ActivityMark => {
    const s = step(activity);
    if (s?.absent) return 'absent';
    const attempt = attemptOf(s);
    return (attempt && sectionMark(attempt, ctx)) ?? 'pending';
  };

  const writing = step('writing');
  const speaking = step('speaking');
  let mediation: ActivityMark;
  if (writing?.absent || speaking?.absent) {
    mediation = 'absent';
  } else {
    const written = completed(attemptOf(writing));
    const oral = completed(attemptOf(speaking));
    mediation = mediationActivityMark(
      oral ? mediationPoints(oral, ctx, 'oral-mediation') : undefined,
      written ? mediationPoints(written, ctx, 'coproduction') : undefined,
      ctx.spec.passRule,
    );
  }

  const marks: Record<Activity, ActivityMark> = {
    reading: mark('reading'),
    listening: mark('listening'),
    writing: mark('writing'),
    speaking: mark('speaking'),
    mediation,
  };
  return computeExamResult(marks, ctx.spec.passRule);
}
