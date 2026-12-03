import type { TaskLookup } from '../../content/contentCatalog';
import type { TaskSpec } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import type { WritingTaskContent } from '../../content/writingContent';
import type { Attempt, TaskAttempt } from '../../data/attempts';
import type { Level } from '../../domain/types';

export type WritingMedium = NonNullable<TaskAttempt['medium']>;

export interface WritingSectionTask {
  task: WritingTaskContent;
  spec: TaskSpec;
}

/** Screen of a handed-in writing attempt (package, marks, results). */
export function writingAttemptPath(id: string): string {
  return `/writing/attempt/${id}`;
}

/** Query string that carries the "I'll write on paper" choice from the Writing home. */
export function mediumQuery(medium: WritingMedium): string {
  return medium === 'paper' ? '?medium=paper' : '';
}

export function writingTaskSpec(level: Level, slot: string): TaskSpec | undefined {
  return getExamSpec(level).activities.writing.tasks.find((s) => s.id === slot);
}

export function newWritingTaskAttempt(
  task: WritingTaskContent,
  medium: WritingMedium,
  now: number,
): Attempt {
  return {
    id: crypto.randomUUID(),
    mode: 'task',
    level: task.level,
    activity: 'writing',
    status: 'in-progress',
    startedAt: now,
    tasks: [{ taskId: task.id, answers: {}, plays: 0, text: '', medium }],
  };
}

/** Section: one typed/paper choice for every task. */
export function withMedium(attempt: Attempt, medium: WritingMedium): Attempt {
  return { ...attempt, tasks: attempt.tasks.map((t) => ({ ...t, text: t.text ?? '', medium })) };
}

/** The content and exam-spec slot of every task of the attempt; null if any no longer exists. */
export function resolveWritingTasks(
  attempt: Attempt,
  content: Pick<TaskLookup, 'getWriting'>,
): WritingSectionTask[] | null {
  const resolved: WritingSectionTask[] = [];
  for (const entry of attempt.tasks) {
    const task = content.getWriting(entry.taskId);
    const spec = task && writingTaskSpec(attempt.level, task.slot);
    if (!task || !spec) return null;
    resolved.push({ task, spec });
  }
  return resolved;
}

/** Handed in: nothing graded yet, every task waits for its external correction. */
export function submitWriting(attempt: Attempt, now: number, timedOut: boolean): Attempt {
  return {
    ...attempt,
    status: 'completed',
    finishedAt: now,
    ...(timedOut ? { timedOut: true } : {}),
    tasks: attempt.tasks.map((t) => ({ ...t, grading: { status: 'pending', marks: {} } })),
  };
}

export type WordRangeState = 'below' | 'within' | 'above';

export function wordRangeState(count: number, min: number, max: number): WordRangeState {
  if (count < min) return 'below';
  return count > max ? 'above' : 'within';
}
