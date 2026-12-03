import type { Attempt, TaskAttempt } from '../data/attempts';
import type { Band, CriterionId } from '../domain/grading';
import type { MarkContext, TaskMarking } from '../domain/progress/marks';

const FOUR: CriterionId[] = ['task-fulfilment', 'organisation', 'range', 'accuracy'];
const FIVE: CriterionId[] = [...FOUR, 'phonological-control'];
const MEDIATION: CriterionId[] = ['mediation-task', 'mediation-strategies'];

const MARKINGS: Record<string, TaskMarking> = {
  w1: { part: 'written-production', own: FOUR, mediation: [] },
  w2: { part: 'coproduction', own: FOUR, mediation: MEDIATION },
  s1: { part: 'monologue', own: FIVE, mediation: [] },
  s2: { part: 'dialogue', own: FIVE, mediation: [] },
  sm: { part: 'oral-mediation', own: [], mediation: MEDIATION },
};

/** A B1-like context: pass rule 5 / 6.5, writing out of 80. */
export const CTX: MarkContext = {
  spec: {
    passRule: { scale: 10, decimals: 1, minPerActivity: 5, minMean: 6.5, keepThreshold: 6.5 },
    activities: { writing: { maxRawScore: 80 } },
  },
  criteriaOf: (taskId) => MARKINGS[taskId],
};

/** A graded task whose every criterion (own and mediation) has the band `value`. */
export function gradedTask(taskId: string, value: Band): TaskAttempt {
  const marking = MARKINGS[taskId];
  if (!marking) throw new Error(taskId);
  const marks: Partial<Record<CriterionId, Band>> = {};
  for (const c of [...marking.own, ...marking.mediation]) marks[c] = value;
  return { taskId, answers: {}, plays: 0, grading: { status: 'graded', marks } };
}

export function pendingTask(taskId: string): TaskAttempt {
  return { taskId, answers: {}, plays: 0, grading: { status: 'pending', marks: {} } };
}

export function attempt(over: Partial<Attempt> & Pick<Attempt, 'id' | 'activity'>): Attempt {
  return {
    mode: 'section',
    level: 'B1',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: [],
    ...over,
  };
}
