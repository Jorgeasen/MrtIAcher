import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useSectionClock } from './useSectionClock';

const attempt = { startedAt: 1_000_000, deadlineAt: 1_000_000 + 60 * 60_000 };

it('reports the remaining and elapsed time from startedAt and deadlineAt', () => {
  const current = 1_000_000 + 10 * 60_000;
  const { result } = renderHook(() => useSectionClock(attempt, () => current));
  expect(result.current.remainingMs).toBe(50 * 60_000);
  expect(result.current.elapsedMs).toBe(10 * 60_000);
  expect(result.current.expired).toBe(false);
});

it('ticks and reports expiry once the deadline has passed', () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  let current = 1_000_000;
  const { result } = renderHook(() => useSectionClock(attempt, () => current));
  expect(result.current.expired).toBe(false);
  current = attempt.deadlineAt + 5_000;
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(result.current.expired).toBe(true);
  expect(result.current.remainingMs).toBe(0);
  vi.useRealTimers();
});
