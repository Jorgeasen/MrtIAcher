import { useEffect, useState } from 'react';
import type { Attempt } from '../../data/attempts';

export interface SectionClock {
  remainingMs: number;
  elapsedMs: number;
  expired: boolean;
}

const TICK_MS = 1000;

/**
 * Countdown of a section attempt. It is derived from `startedAt` and `deadlineAt`, so it keeps
 * running with the app closed. `now` is injectable so tests control the time.
 */
export function useSectionClock(
  attempt: Pick<Attempt, 'startedAt' | 'deadlineAt'>,
  now: () => number = Date.now,
): SectionClock {
  const [current, setCurrent] = useState(() => now());

  useEffect(() => {
    const id = setInterval(() => setCurrent(now()), TICK_MS);
    return () => clearInterval(id);
  }, [now]);

  const deadline = attempt.deadlineAt ?? attempt.startedAt;
  return {
    remainingMs: Math.max(0, deadline - current),
    elapsedMs: Math.max(0, current - attempt.startedAt),
    expired: current >= deadline,
  };
}

/** m:ss (rounding up, so the last second shows 0:01). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
