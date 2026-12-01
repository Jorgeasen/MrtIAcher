import type { TaskContent } from '../../content/taskContent';
import type { Attempt } from '../../data/attempts';

export function newTaskAttempt(task: TaskContent): Attempt {
  return {
    id: crypto.randomUUID(),
    mode: 'task',
    level: task.level,
    activity: task.activity,
    status: 'in-progress',
    startedAt: Date.now(),
    tasks: [{ taskId: task.id, answers: {}, plays: 0 }],
  };
}

/** Dónde se continúa un intento en curso. */
export function resumePath(attempt: Attempt): string {
  const first = attempt.tasks[0];
  return attempt.mode === 'section' || !first
    ? `/${attempt.activity}/section`
    : `/${attempt.activity}/practice/${first.taskId}`;
}

export function abandoned(attempt: Attempt): Attempt {
  return { ...attempt, status: 'abandoned', finishedAt: Date.now() };
}

export function reviewPath(attempt: Attempt): string {
  const first = attempt.tasks[0];
  return `/${attempt.activity}/practice/${first?.taskId ?? ''}/review/${attempt.id}`;
}
