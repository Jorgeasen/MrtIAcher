import type { Attempt } from '../../data/attempts';
import { ACTIVITIES, type Activity, type Level } from '../types';
import { endedAt, latestMediation, sectionMark, type MarkContext } from './marks';

export interface MarkPoint {
  at: number;
  mark: number;
}

/**
 * Series (date, mark) per activity, oldest first: every marked section attempt of the level. The
 * mediation series has a point each time a writing or speaking attempt changes the combined mark.
 */
export function markHistory(
  attempts: readonly Attempt[],
  level: Level,
  ctx: MarkContext,
): Record<Activity, MarkPoint[]> {
  const ofLevel = attempts
    .filter((a) => a.level === level && a.status === 'completed')
    .sort((a, b) => endedAt(a) - endedAt(b));
  const history = {} as Record<Activity, MarkPoint[]>;
  for (const activity of ACTIVITIES) history[activity] = [];
  ofLevel.forEach((attempt, i) => {
    const at = endedAt(attempt);
    const mark = sectionMark(attempt, ctx);
    if (typeof mark === 'number') history[attempt.activity].push({ at, mark });
    if (attempt.activity === 'writing' || attempt.activity === 'speaking') {
      const combined = latestMediation(ofLevel.slice(0, i + 1), ctx).mark;
      const series = history.mediation;
      const last = series[series.length - 1];
      if (typeof combined === 'number' && last?.mark !== combined) {
        series.push({ at, mark: combined });
      }
    }
  });
  return history;
}
