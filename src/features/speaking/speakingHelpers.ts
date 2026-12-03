import type { ContentCatalog, TaskLookup } from '../../content/contentCatalog';
import { gradedCriteria, type TaskSpec } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import type { Rubric } from '../../content/rubric';
import type { SpeakingTaskContent } from '../../content/speakingContent';
import type { Attempt, TaskAttempt } from '../../data/attempts';
import type { CriterionId } from '../../domain/grading';
import { composeSection, type TaskRef } from '../../domain/taskSelection';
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

/**
 * How long the candidate should speak in a slot, in minutes, for the UI language: "5–5.5" (en),
 * "5–5,5" (es), or "5" when the minimum and the maximum are the same. Null without a speaking time.
 */
export function speakingMinutesRange(spec: TaskSpec, locale: string): string | null {
  const { speakingMinutesMin: min, speakingMinutesMax: max } = spec;
  if (min === undefined && max === undefined) return null;
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const low = min ?? max ?? 0;
  const high = max ?? low;
  return low === high ? format.format(low) : `${format.format(low)}–${format.format(high)}`;
}

/** The exam-spec slot of an oral task (speaking-1, speaking-2 or mediation-oral). */
export function speakingTaskSpec(
  level: Level,
  task: { activity: SpeakingTaskContent['activity']; slot: string },
): TaskSpec | undefined {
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
  content: Pick<ContentCatalog, 'findRef'>,
): string[] {
  const ids = new Set<string>();
  for (const attempt of attempts) {
    for (const entry of attempt.tasks) {
      if (entry.recordingId === undefined) continue;
      const type = oralRef(content, entry.taskId)?.type;
      if (type !== 'oral-monologue' && type !== 'oral-dialogue') continue;
      if (entry.grading?.marks[PHONOLOGICAL_CONTROL] === undefined) ids.add(entry.recordingId);
    }
  }
  return [...ids];
}

/** Index entry (no body) of an oral task: speaking or oral mediation; undefined otherwise. */
export function oralRef(content: Pick<ContentCatalog, 'findRef'>, taskId: string) {
  const ref = content.findRef(taskId);
  return ref && (ref.activity === 'speaking' || ref.activity === 'mediation')
    ? { ...ref, activity: ref.activity }
    : undefined;
}

/** The oral slots in exam order: monologue, dialogue and oral mediation. */
export function oralSlots(level: Level): TaskSpec[] {
  const exam = getExamSpec(level);
  return [
    ...exam.activities.speaking.tasks,
    ...exam.activities.mediation.tasks.filter((s) => s.type === 'oral-mediation'),
  ];
}

/** Oral tasks of the level: oral mediation lives in the mediation folder but is practised here. */
export function oralRefs(content: Pick<ContentCatalog, 'listRefs'>, level: Level): TaskRef[] {
  return [...content.listRefs(level, 'speaking'), ...content.listRefs(level, 'mediation')];
}

/** One task per oral slot, preferring tasks not done recently; null if a slot has no tasks. */
export function composeSpeakingSection(
  level: Level,
  content: Pick<ContentCatalog, 'listRefs'>,
  recentIds: readonly string[],
  random: () => number,
): TaskRef[] | null {
  return composeSection(
    oralSlots(level).map((s) => s.id),
    oralRefs(content, level),
    recentIds,
    random,
  );
}

/** Shared preparation of the full oral section (the three cards at once). */
export function speakingSectionPrepMinutes(level: Level): number {
  return getExamSpec(level).activities.speaking.prepMinutes ?? 0;
}

/** A speaking section: no deadline (the conversation happens in claude.ai, with a guide clock). */
export function newSpeakingSectionAttempt(
  level: Level,
  taskIds: readonly string[],
  now: number,
): Attempt {
  return {
    id: crypto.randomUUID(),
    mode: 'section',
    level,
    activity: 'speaking',
    status: 'in-progress',
    startedAt: now,
    tasks: taskIds.map((taskId) => ({ taskId, answers: {}, plays: 0 })),
  };
}

export interface ResolvedSpeakingTask {
  task: SpeakingTaskContent;
  spec: TaskSpec;
}

/** The content and slot of every task of the attempt; null if any of them no longer exists. */
export function resolveSpeakingTasks(
  attempt: Attempt,
  content: Pick<TaskLookup, 'getSpeaking'>,
): ResolvedSpeakingTask[] | null {
  const resolved: ResolvedSpeakingTask[] = [];
  for (const entry of attempt.tasks) {
    const task = content.getSpeaking(entry.taskId);
    const spec = task && speakingTaskSpec(attempt.level, task);
    if (!task || !spec) return null;
    resolved.push({ task, spec });
  }
  return resolved;
}

/**
 * One examiner pass (voice) for several tasks (a section); undefined when the rubric lacks the oral
 * descriptors of any of them.
 */
export function speakingVoicePass(
  level: Level,
  tasks: readonly ResolvedSpeakingTask[],
  rubric: Rubric | undefined,
): string | undefined {
  return passFor(
    level,
    tasks.map(({ task, spec }) => ({ task, taskSpec: spec })),
    rubric,
    'voice',
  );
}

function passFor(
  level: Level,
  tasks: readonly { task: SpeakingTaskContent; taskSpec: TaskSpec; transcript?: string }[],
  rubric: Rubric | undefined,
  mode: 'voice' | 'transcript',
): string | undefined {
  if (!rubric || tasks.length === 0) return undefined;
  if (!tasks.every(({ task }) => rubric.oral?.[task.type])) return undefined;
  try {
    return buildSpeakingPass({
      level,
      rubric,
      mode,
      tasks: tasks.map(({ task, taskSpec, transcript }) => ({
        content: task,
        taskSpec,
        criteria: gradedCriteria(getExamSpec(level), taskSpec).own,
        ...(transcript !== undefined ? { transcript } : {}),
      })),
    });
  } catch (error) {
    // A rubric with some oral descriptors missing: treated as "not available yet".
    console.error('Could not build the speaking pass', error);
    return undefined;
  }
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
  return passFor(
    level,
    [{ task, taskSpec, ...(transcript !== undefined ? { transcript } : {}) }],
    rubric,
    mode,
  );
}
