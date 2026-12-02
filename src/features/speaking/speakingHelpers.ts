import type { ContentCatalog } from '../../content/contentCatalog';
import { gradedCriteria, type TaskSpec } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import type { Rubric } from '../../content/rubric';
import type { SpeakingTaskContent } from '../../content/speakingContent';
import type { Attempt, TaskAttempt } from '../../data/attempts';
import type { CriterionId } from '../../domain/grading';
import type { Level } from '../../domain/types';
import { buildSpeakingPass } from '../../prompts/speakingPass';

export const PHONOLOGICAL_CONTROL: CriterionId = 'phonological-control';

/** Screen of a finished speaking attempt (pass, marks, self-assessment, results). */
export function speakingAttemptPath(id: string): string {
  return `/speaking/attempt/${id}`;
}

export function speakingPracticePath(taskId: string): string {
  return `/speaking/practice/${taskId}`;
}

/** File name for a downloaded recording, with an extension from its MIME type (webm by default). */
export function recordingFileName(taskId: string, mimeType: string): string {
  const type = mimeType.toLowerCase();
  const extension = type.includes('mp4') ? 'mp4' : type.includes('ogg') ? 'ogg' : 'webm';
  return `${taskId}-recording.${extension}`;
}

/** The exam-spec slot of an oral task (speaking-1, speaking-2 or mediation-oral). */
export function speakingTaskSpec(level: Level, task: SpeakingTaskContent): TaskSpec | undefined {
  return getExamSpec(level).activities[task.activity].tasks.find((s) => s.id === task.slot);
}

export function newSpeakingTaskAttempt(task: SpeakingTaskContent, now: number): Attempt {
  return {
    id: crypto.randomUUID(),
    mode: 'task',
    level: task.level,
    activity: 'speaking',
    status: 'in-progress',
    startedAt: now,
    tasks: [{ taskId: task.id, answers: {}, plays: 0 }],
  };
}

export type SpeakingOutcome = Pick<TaskAttempt, 'recordingId' | 'transcript' | 'metrics' | 'notes'>;

/** Finished: every task waits for its external correction; empty fields are left out. */
export function completeSpeaking(attempt: Attempt, now: number, outcome: SpeakingOutcome): Attempt {
  const extra: SpeakingOutcome = {};
  if (outcome.recordingId !== undefined) extra.recordingId = outcome.recordingId;
  if (outcome.transcript !== undefined && outcome.transcript.trim() !== '') {
    extra.transcript = outcome.transcript;
  }
  if (outcome.metrics !== undefined) extra.metrics = outcome.metrics;
  if (outcome.notes !== undefined && outcome.notes.trim() !== '') extra.notes = outcome.notes;
  return {
    ...attempt,
    status: 'completed',
    finishedAt: now,
    tasks: attempt.tasks.map((t) => ({
      ...t,
      ...extra,
      grading: { status: 'pending', marks: {} },
    })),
  };
}

/**
 * Recordings that the soft limit must keep: those of monologue and dialogue tasks whose
 * phonological control is not self-assessed yet (the learner still has to listen to them).
 */
export function protectedRecordingIds(
  attempts: readonly Attempt[],
  content: Pick<ContentCatalog, 'getSpeaking'>,
): string[] {
  const ids = new Set<string>();
  for (const attempt of attempts) {
    for (const entry of attempt.tasks) {
      if (entry.recordingId === undefined) continue;
      const type = content.getSpeaking(entry.taskId)?.type;
      if (type !== 'oral-monologue' && type !== 'oral-dialogue') continue;
      if (entry.grading?.marks[PHONOLOGICAL_CONTROL] === undefined) ids.add(entry.recordingId);
    }
  }
  return [...ids];
}

/**
 * The examiner pass (voice) or the transcript package of one task; undefined when the level's
 * rubric has no oral descriptors for the task type yet.
 */
export function speakingPassText(input: {
  level: Level;
  task: SpeakingTaskContent;
  taskSpec: TaskSpec;
  rubric: Rubric | undefined;
  mode: 'voice' | 'transcript';
  transcript?: string;
}): string | undefined {
  const { level, task, taskSpec, rubric, mode, transcript } = input;
  if (!rubric?.oral?.[task.type]) return undefined;
  try {
    return buildSpeakingPass({
      level,
      rubric,
      mode,
      tasks: [
        {
          content: task,
          taskSpec,
          criteria: gradedCriteria(getExamSpec(level), taskSpec).own,
          ...(transcript !== undefined ? { transcript } : {}),
        },
      ],
    });
  } catch (error) {
    // A rubric with some oral descriptors missing: treated as "not available yet".
    console.error('Could not build the speaking pass', error);
    return undefined;
  }
}
