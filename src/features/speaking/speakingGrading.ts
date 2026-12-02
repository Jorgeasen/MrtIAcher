import type { ContentCatalog } from '../../content/contentCatalog';
import { gradedCriteria } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import type { SpeakingTaskContent } from '../../content/speakingContent';
import type { Attempt } from '../../data/attempts';
import {
  FEEDBACK_MAX,
  pointsFor,
  type Band,
  type CriterionId,
  type ExternalGrading,
} from '../../domain/grading';
import type { Level, OralTaskType } from '../../domain/types';
import { applyGrading, type GradingSource } from '../grading/gradingHelpers';
import type { BandMarks } from '../grading/ManualMarks';
import { PHONOLOGICAL_CONTROL, resolveSpeakingTasks, speakingTaskSpec } from './speakingHelpers';

/** Criteria of a mediation part (written or oral), /20. */
export const MEDIATION_CRITERIA: readonly CriterionId[] = [
  'mediation-task',
  'mediation-strategies',
];

/** What the speaking grading screens need to know about one task of the attempt. */
export interface SpeakingGradingTask {
  taskId: string;
  title: string;
  type: OralTaskType;
  /** Every criterion of the slot, phonological control included where it applies. */
  criteria: CriterionId[];
  /** Criteria the learner sets themselves (phonological control in monologue and dialogue). */
  selfAssessed: CriterionId[];
  recordingId?: string;
}

/** The criteria of the task's exam slot. */
export function speakingCriteria(level: Level, task: SpeakingTaskContent): CriterionId[] {
  const spec = speakingTaskSpec(level, task);
  return spec ? gradedCriteria(getExamSpec(level), spec).own : [];
}

export function selfAssessedCriteria(criteria: readonly CriterionId[]): CriterionId[] {
  return criteria.includes(PHONOLOGICAL_CONTROL) ? [PHONOLOGICAL_CONTROL] : [];
}

export function speakingGradingTasks(
  attempt: Attempt,
  content: Pick<ContentCatalog, 'getSpeaking'>,
): SpeakingGradingTask[] | null {
  const resolved = resolveSpeakingTasks(attempt, content);
  if (!resolved) return null;
  return resolved.map(({ task }, i) => {
    const criteria = speakingCriteria(attempt.level, task);
    const recordingId = attempt.tasks[i]?.recordingId;
    return {
      taskId: task.id,
      title: task.title,
      type: task.type,
      criteria,
      selfAssessed: selfAssessedCriteria(criteria),
      ...(recordingId !== undefined ? { recordingId } : {}),
    };
  });
}

/**
 * Stores marks on one task: graded (through applyGrading, so every criterion is checked) once all
 * of them have a band, otherwise pending with what is known so far. Self-assessment fields survive.
 */
function store(
  attempt: Attempt,
  taskId: string,
  grading: Omit<ExternalGrading, 'status'>,
  source: GradingSource | undefined,
  criteria: readonly CriterionId[],
  now: number,
): Attempt {
  const extras: Pick<ExternalGrading, 'selfAssessed' | 'suggested'> = {
    ...(grading.selfAssessed ? { selfAssessed: grading.selfAssessed } : {}),
    ...(grading.suggested ? { suggested: grading.suggested } : {}),
  };
  if (criteria.every((c) => grading.marks[c] !== undefined)) {
    const graded = applyGrading(
      attempt,
      taskId,
      grading.marks,
      source ?? 'manual',
      grading.feedback,
      now,
      criteria,
    );
    return {
      ...graded,
      tasks: graded.tasks.map((t) =>
        t.taskId === taskId && t.grading ? { ...t, grading: { ...t.grading, ...extras } } : t,
      ),
    };
  }
  const text = grading.feedback?.trim().slice(0, FEEDBACK_MAX);
  const pending: ExternalGrading = {
    status: 'pending',
    marks: { ...grading.marks },
    ...extras,
    ...(source ? { source } : {}),
    ...(text ? { feedback: text } : {}),
    gradedAt: now,
  };
  return {
    ...attempt,
    tasks: attempt.tasks.map((t) => (t.taskId === taskId ? { ...t, grading: pending } : t)),
  };
}

/**
 * Marks from claude.ai or entered by hand for the criteria the learner does not set. A band for a
 * self-assessed criterion is never taken from them: Claude's estimate goes to `suggested` and the
 * learner's own band (if already chosen) is kept. Throws IncompleteMarksError when another criterion
 * has no band.
 */
export function applySpeakingMarks(
  attempt: Attempt,
  taskId: string,
  input: {
    marks: BandMarks;
    suggested?: BandMarks;
    source: GradingSource;
    feedback: string | undefined;
    now: number;
    criteria: readonly CriterionId[];
  },
): Attempt {
  const { criteria } = input;
  const selfCriteria = selfAssessedCriteria(criteria);
  const others = criteria.filter((c) => !selfCriteria.includes(c));
  // Validates the other criteria (throws IncompleteMarksError) without storing anything.
  applyGrading(attempt, taskId, input.marks, input.source, undefined, input.now, others);

  const previous = attempt.tasks.find((t) => t.taskId === taskId)?.grading;
  const marks: BandMarks = {};
  for (const c of others) marks[c] = input.marks[c];
  const kept = previous?.selfAssessed?.filter((c) => selfCriteria.includes(c)) ?? [];
  for (const c of kept) {
    const band = previous?.marks[c];
    if (band !== undefined) marks[c] = band;
  }
  const suggested: BandMarks = { ...previous?.suggested };
  for (const c of selfCriteria) {
    const band = input.suggested?.[c];
    if (band !== undefined) suggested[c] = band;
  }
  return store(
    attempt,
    taskId,
    {
      marks,
      feedback: input.feedback,
      ...(kept.length > 0 ? { selfAssessed: kept } : {}),
      ...(Object.keys(suggested).length > 0 ? { suggested } : {}),
    },
    input.source,
    criteria,
    input.now,
  );
}

/** The learner's own phonological-control band: the task is graded once the rest is marked too. */
export function applySelfAssessment(
  attempt: Attempt,
  taskId: string,
  band: Band,
  now: number,
  criteria: readonly CriterionId[],
): Attempt {
  const previous = attempt.tasks.find((t) => t.taskId === taskId)?.grading;
  return store(
    attempt,
    taskId,
    {
      marks: { ...previous?.marks, [PHONOLOGICAL_CONTROL]: band },
      feedback: previous?.feedback,
      selfAssessed: [PHONOLOGICAL_CONTROL],
      ...(previous?.suggested ? { suggested: previous.suggested } : {}),
    },
    previous?.source,
    criteria,
    now,
  );
}

/** Points of a graded task (`undefined` while pending). */
export function gradedPoints(
  grading: ExternalGrading | undefined,
  criteria: readonly CriterionId[],
): number | undefined {
  return grading?.status === 'graded' ? pointsFor(grading, criteria) : undefined;
}

/** Newest graded written mediation /20 (`attempts`: writing attempts, newest first). */
export function latestWrittenMediation(
  attempts: readonly Attempt[],
  content: Pick<ContentCatalog, 'getWriting'>,
): number | undefined {
  for (const attempt of attempts) {
    for (const entry of attempt.tasks) {
      if (content.getWriting(entry.taskId)?.type !== 'written-coproduction-mediation') continue;
      const points = gradedPoints(entry.grading, MEDIATION_CRITERIA);
      if (points !== undefined) return points;
    }
  }
  return undefined;
}

/** Newest graded oral mediation /20 (`attempts`: speaking attempts, newest first). */
export function latestOralMediation(
  attempts: readonly Attempt[],
  content: Pick<ContentCatalog, 'getSpeaking'>,
): number | undefined {
  for (const attempt of attempts) {
    for (const entry of attempt.tasks) {
      if (content.getSpeaking(entry.taskId)?.type !== 'oral-mediation') continue;
      const points = gradedPoints(entry.grading, MEDIATION_CRITERIA);
      if (points !== undefined) return points;
    }
  }
  return undefined;
}
