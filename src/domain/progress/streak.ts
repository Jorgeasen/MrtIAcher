import type { Attempt } from '../../data/attempts';
import { startOfLocalDay } from '../vocab/answer';

/** Local-day starts with practice: a finished attempt or a vocabulary review. */
export function practiceDays(
  attempts: readonly Attempt[],
  logs: readonly { reviewedAt: number }[],
): Set<number> {
  const days = new Set<number>();
  for (const attempt of attempts) {
    if (attempt.status !== 'completed') continue;
    days.add(startOfLocalDay(attempt.finishedAt ?? attempt.startedAt));
  }
  for (const log of logs) days.add(startOfLocalDay(log.reviewedAt));
  return days;
}

/** Local midnight of the day before the one starting at `day` (calendar-safe across DST). */
function previousDay(day: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() - 1);
  return startOfLocalDay(date.getTime());
}

/** Consecutive practice days up to today; if there is none yet today, up to yesterday. */
export function streak(days: ReadonlySet<number>, now: number): number {
  let day = startOfLocalDay(now);
  if (!days.has(day)) day = previousDay(day);
  let count = 0;
  while (days.has(day)) {
    count += 1;
    day = previousDay(day);
  }
  return count;
}
