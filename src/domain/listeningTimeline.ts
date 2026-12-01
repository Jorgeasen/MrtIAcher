export interface GuidedTaskTiming {
  readingSeconds: number;
  audioSeconds: number;
  pauseSeconds: number;
  reviewSeconds: number;
  plays: number;
}

export type PhaseKind = 'reading' | 'play' | 'pause' | 'review';

export interface Phase {
  taskIndex: number;
  kind: PhaseKind;
  playNumber?: number;
  startsAt: number; // segundos desde el inicio
  endsAt: number;
}

export function buildTimeline(tasks: readonly GuidedTaskTiming[]): Phase[] {
  const phases: Phase[] = [];
  let t = 0;
  const push = (taskIndex: number, kind: PhaseKind, seconds: number, playNumber?: number) => {
    phases.push({
      taskIndex,
      kind,
      ...(playNumber !== undefined ? { playNumber } : {}),
      startsAt: t,
      endsAt: t + seconds,
    });
    t += seconds;
  };
  tasks.forEach((task, i) => {
    push(i, 'reading', task.readingSeconds);
    for (let p = 1; p <= task.plays; p++) {
      push(i, 'play', task.audioSeconds, p);
      if (p < task.plays) push(i, 'pause', task.pauseSeconds);
    }
    push(i, 'review', task.reviewSeconds);
  });
  return phases;
}

export function phaseAt(
  timeline: readonly Phase[],
  elapsedSeconds: number,
): { phase: Phase; offsetSeconds: number } | { done: true } {
  const phase = timeline.find((p) => elapsedSeconds >= p.startsAt && elapsedSeconds < p.endsAt);
  return phase ? { phase, offsetSeconds: elapsedSeconds - phase.startsAt } : { done: true };
}
