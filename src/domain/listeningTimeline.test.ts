import { describe, expect, it } from 'vitest';
import { buildTimeline, phaseAt } from './listeningTimeline';

const timing = {
  readingSeconds: 120,
  audioSeconds: 150,
  pauseSeconds: 30,
  reviewSeconds: 60,
  plays: 2,
};
const tasks = [timing, timing, timing];

describe('buildTimeline', () => {
  const t = buildTimeline(tasks);
  it('lays out reading, plays, pause and review without gaps', () => {
    expect(t.slice(0, 5)).toEqual([
      { taskIndex: 0, kind: 'reading', startsAt: 0, endsAt: 120 },
      { taskIndex: 0, kind: 'play', playNumber: 1, startsAt: 120, endsAt: 270 },
      { taskIndex: 0, kind: 'pause', startsAt: 270, endsAt: 300 },
      { taskIndex: 0, kind: 'play', playNumber: 2, startsAt: 300, endsAt: 450 },
      { taskIndex: 0, kind: 'review', startsAt: 450, endsAt: 510 },
    ]);
    expect(t).toHaveLength(15);
    expect(t[14]?.endsAt).toBe(1530);
    expect(t[5]).toMatchObject({ taskIndex: 1, kind: 'reading', startsAt: 510 });
  });
});

describe('phaseAt', () => {
  const t = buildTimeline(tasks);
  it('finds the phase and offset', () => {
    expect(phaseAt(t, 125)).toMatchObject({
      offsetSeconds: 5,
      phase: { kind: 'play', playNumber: 1 },
    });
  });
  it('is done after the end', () => {
    expect(phaseAt(t, 10_000)).toEqual({ done: true });
  });
});
