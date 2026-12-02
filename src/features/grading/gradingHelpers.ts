import type { Attempt } from '../../data/attempts';
import { gradedCriteria, type ExamSpec, type TaskSpec } from '../../content/examSpec';
import {
  FEEDBACK_MAX,
  type Band,
  type CriterionId,
  type ExternalGrading,
} from '../../domain/grading';

export type GradingSource = NonNullable<ExternalGrading['source']>;

/** Marks without a band for every criterion of the task: they are never stored as graded. */
export class IncompleteMarksError extends Error {
  constructor(
    readonly taskId: string,
    readonly missing: readonly CriterionId[],
  ) {
    super(`Marks for ${taskId} are missing: ${missing.join(', ')}`);
    this.name = 'IncompleteMarksError';
  }
}

/**
 * Marks one task of the attempt as graded (overwriting any earlier grading). The feedback is
 * stored trimmed and cut to FEEDBACK_MAX; blank feedback is left out. Other tasks stay as they are.
 * With `required` (the task's own and mediation criteria), throws IncompleteMarksError when any of
 * them has no band.
 */
export function applyGrading(
  attempt: Attempt,
  taskId: string,
  marks: Partial<Record<CriterionId, Band>>,
  source: GradingSource,
  feedback: string | undefined,
  now: number,
  required: readonly CriterionId[] = [],
): Attempt {
  const missing = required.filter((c) => marks[c] === undefined);
  if (missing.length > 0) throw new IncompleteMarksError(taskId, missing);
  const text = feedback?.trim().slice(0, FEEDBACK_MAX);
  const grading: ExternalGrading = {
    status: 'graded',
    marks: { ...marks },
    source,
    gradedAt: now,
    ...(text ? { feedback: text } : {}),
  };
  return {
    ...attempt,
    tasks: attempt.tasks.map((t) => (t.taskId === taskId ? { ...t, grading } : t)),
  };
}

/** What the grading screens need to know about one task of the attempt. */
export interface GradingTask {
  taskId: string;
  title: string;
  /** Criteria of the writing task (/ownMax, 40). */
  own: CriterionId[];
  ownMax: number;
  /** Written-mediation criteria graded on the same text (/mediationMax, 20); empty if none. */
  mediation: CriterionId[];
  mediationMax: number;
}

/** Neutral input of gradingTasks: a task of the attempt with its exam-spec slot. */
export interface GradingTaskInput {
  id: string;
  title: string;
  spec: TaskSpec;
}

export function gradingTasks(spec: ExamSpec, resolved: readonly GradingTaskInput[]): GradingTask[] {
  return resolved.map(({ id, title, spec: taskSpec }) => {
    const { own, mediation } = gradedCriteria(spec, taskSpec);
    const shared = spec.activities.mediation.tasks.find((t) => t.sharedWith === taskSpec.id);
    return {
      taskId: id,
      title,
      own,
      ownMax: taskSpec.maxScore,
      mediation,
      mediationMax: mediation.length > 0 ? (shared?.maxScore ?? 0) : 0,
    };
  });
}
