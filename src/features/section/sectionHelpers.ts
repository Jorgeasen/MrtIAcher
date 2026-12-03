import type { TaskLookup } from '../../content/contentCatalog';
import type { TaskSpec } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import type { TaskContent } from '../../content/taskContent';
import { toScorableTask } from '../../content/toScorableTask';
import type { Attempt, AttemptActivity } from '../../data/attempts';
import { toScaleMark } from '../../domain/scoring';
import { scoreTask } from '../../domain/taskScoring';
import { buildTimeline, type GuidedTaskTiming, type Phase } from '../../domain/listeningTimeline';
import type { Level } from '../../domain/types';
import { audioUrl, fetchAudio } from '../listening/audioUrl';

export interface SectionTask {
  task: TaskContent;
  spec: TaskSpec;
}

export function sectionPath(activity: string): string {
  return `/${activity}/section`;
}

export function resultsPath(attempt: Pick<Attempt, 'activity' | 'id'>): string {
  return `/${attempt.activity}/section/results/${attempt.id}`;
}

export function newSectionAttempt(
  level: Level,
  activity: AttemptActivity,
  taskIds: readonly string[],
  now: number,
): Attempt {
  const minutes = getExamSpec(level).activities[activity].durationMinutes ?? 0;
  return {
    id: crypto.randomUUID(),
    mode: 'section',
    level,
    activity,
    status: 'in-progress',
    startedAt: now,
    deadlineAt: now + minutes * 60_000,
    tasks: taskIds.map((taskId) => ({ taskId, answers: {}, plays: 0 })),
  };
}

/** The content and spec of every task of the attempt; null if any of them no longer exists. */
export function resolveSectionTasks(
  attempt: Attempt,
  content: Pick<TaskLookup, 'get'>,
): SectionTask[] | null {
  const specs = getExamSpec(attempt.level).activities[attempt.activity].tasks;
  const resolved: SectionTask[] = [];
  for (const entry of attempt.tasks) {
    const task = content.get(entry.taskId);
    const spec = task && specs.find((s) => s.id === task.slot);
    if (!task || !spec) return null;
    resolved.push({ task, spec });
  }
  return resolved;
}

/** Scores every task and the section mark; the attempt becomes `completed`. */
export function finalizeSection(
  attempt: Attempt,
  tasks: readonly SectionTask[],
  timedOut: boolean,
  now: number,
): Attempt {
  const exam = getExamSpec(attempt.level);
  const scored = attempt.tasks.map((entry, i) => {
    const t = tasks[i];
    return t
      ? { ...entry, score: scoreTask(toScorableTask(t.task, t.spec), entry.answers) }
      : entry;
  });
  const points = scored.reduce((sum, t) => sum + (t.score?.points ?? 0), 0);
  const max = exam.activities[attempt.activity].maxRawScore;
  return {
    ...attempt,
    tasks: scored,
    status: 'completed',
    finishedAt: now,
    timedOut,
    sectionMark: toScaleMark(Math.min(points, max), max, exam.passRule),
  };
}

/** Guided listening timeline from the exam spec and the recordings' real durations. */
export function guidedTimeline(tasks: readonly SectionTask[]): Phase[] {
  const timings: GuidedTaskTiming[] = tasks.map(({ task, spec }) => ({
    readingSeconds: spec.readingTimeSeconds ?? 0,
    audioSeconds: task.stimulus?.kind === 'audio' ? task.stimulus.durationSeconds : 0,
    pauseSeconds: spec.pauseBetweenPlaysSeconds ?? 0,
    reviewSeconds: spec.reviewTimeSeconds ?? 0,
    plays: spec.playCount ?? 1,
  }));
  return buildTimeline(timings);
}

/** Tasks whose recording cannot be fetched (missing file, or offline without cache). */
export async function unavailableRecordings(tasks: readonly TaskContent[]): Promise<TaskContent[]> {
  const results = await Promise.all(
    tasks.map(async (task) => {
      if (task.stimulus?.kind !== 'audio') return null;
      try {
        return (await fetchAudio(audioUrl(task.stimulus.audio, task.stimulus.scriptHash)))
          ? null
          : task;
      } catch {
        return task;
      }
    }),
  );
  return results.filter((t): t is TaskContent => t !== null);
}
