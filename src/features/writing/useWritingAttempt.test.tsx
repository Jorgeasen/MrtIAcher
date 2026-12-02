import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { useWritingAttempt } from './useWritingAttempt';

const T0 = new Date('2026-12-02T10:00:00Z').getTime();

function initial(): Attempt {
  return {
    id: 'w1',
    mode: 'section',
    level: 'B1',
    activity: 'writing',
    status: 'in-progress',
    startedAt: T0,
    deadlineAt: T0 + 60 * 60_000,
    tasks: [
      { taskId: 'p', answers: {}, plays: 0, text: '', medium: 'typed' },
      { taskId: 'c', answers: {}, plays: 0, text: '', medium: 'typed' },
    ],
  };
}

let repos: Repositories;
let saves: Attempt[];

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  repos = createMemoryRepositories();
  await repos.attempts.save(initial());
  saves = [];
  const real = repos.attempts.save.bind(repos.attempts);
  repos.attempts.save = (a) => {
    saves.push(structuredClone(a));
    return real(a);
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setup(onSubmitted: (a: Attempt) => void = () => {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>{children}</RepositoryProvider>
  );
  return renderHook(() => useWritingAttempt(initial(), onSubmitted), { wrapper });
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function failNextSave() {
  const real = repos.attempts.save.bind(repos.attempts);
  repos.attempts.save = () => {
    repos.attempts.save = real;
    return Promise.reject(new Error('quota'));
  };
}

it('saves once, 1000 ms after the last keystroke', async () => {
  const { result } = setup();
  act(() => result.current.setText('p', 'Hi'));
  await advance(500);
  act(() => result.current.setText('p', 'Hi Sam'));
  await advance(999);
  expect(saves).toHaveLength(0);
  expect(result.current.attempt.tasks[0]?.text).toBe('Hi Sam');
  await advance(1);
  expect(saves).toHaveLength(1);
  expect((await repos.attempts.get('w1'))?.tasks[0]?.text).toBe('Hi Sam');
});

it('saves at once on pagehide', async () => {
  const { result } = setup();
  act(() => result.current.setText('c', 'Dear Sam'));
  await act(async () => {
    window.dispatchEvent(new Event('pagehide'));
    await Promise.resolve();
  });
  expect(saves).toHaveLength(1);
  expect((await repos.attempts.get('w1'))?.tasks[1]?.text).toBe('Dear Sam');
  await advance(2000);
  expect(saves).toHaveLength(1);
});

it('saves at once when the page becomes hidden', async () => {
  const { result } = setup();
  act(() => result.current.setText('p', 'Hello'));
  const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
  });
  state.mockRestore();
  expect(saves).toHaveLength(1);
  expect((await repos.attempts.get('w1'))?.tasks[0]?.text).toBe('Hello');
});

it('saves on unmount when a change is still waiting', async () => {
  const { result, unmount } = setup();
  act(() => result.current.setText('p', 'Leaving'));
  await act(async () => {
    unmount();
    await Promise.resolve();
  });
  expect((await repos.attempts.get('w1'))?.tasks[0]?.text).toBe('Leaving');
});

it('warns when a save fails, keeps the text and saves it with the next change', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { result } = setup();
  failNextSave();
  act(() => result.current.setText('p', 'Important words'));
  await advance(1000);
  expect(result.current.saveFailed).toBe(true);
  expect(result.current.attempt.tasks[0]?.text).toBe('Important words');

  act(() => result.current.setText('p', 'Important words!'));
  await advance(1000);
  expect(result.current.saveFailed).toBe(false);
  expect((await repos.attempts.get('w1'))?.tasks[0]?.text).toBe('Important words!');
});

it('retries a failed save on pagehide', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { result } = setup();
  failNextSave();
  act(() => result.current.setText('p', 'Retry me'));
  await advance(1000);
  expect(result.current.saveFailed).toBe(true);
  await act(async () => {
    window.dispatchEvent(new Event('pagehide'));
    await Promise.resolve();
  });
  expect(result.current.saveFailed).toBe(false);
  expect((await repos.attempts.get('w1'))?.tasks[0]?.text).toBe('Retry me');
});

it('submits: completed, finishedAt, pending grading on every task, saved, then onSubmitted', async () => {
  const onSubmitted = vi.fn();
  const { result } = setup(onSubmitted);
  act(() => result.current.setText('p', 'My blog post'));
  vi.setSystemTime(T0 + 5_000);
  await act(async () => {
    await result.current.submit();
  });
  const stored = await repos.attempts.get('w1');
  expect(stored?.status).toBe('completed');
  expect(stored?.finishedAt).toBe(T0 + 5_000);
  expect(stored?.timedOut).toBeFalsy();
  expect(stored?.tasks.map((t) => t.grading)).toEqual([
    { status: 'pending', marks: {} },
    { status: 'pending', marks: {} },
  ]);
  expect(stored?.tasks[0]?.text).toBe('My blog post');
  expect(onSubmitted).toHaveBeenCalledWith(stored);

  // Nothing in progress is written after the hand-in (no late debounce, no unmount flush).
  await advance(2000);
  window.dispatchEvent(new Event('pagehide'));
  await advance(0);
  expect((await repos.attempts.get('w1'))?.status).toBe('completed');
});

it('marks a timed-out submit', async () => {
  const { result } = setup();
  await act(async () => {
    await result.current.submit(true);
  });
  expect((await repos.attempts.get('w1'))?.timedOut).toBe(true);
});

it('keeps the text and stays in progress when the submit fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const onSubmitted = vi.fn();
  const { result } = setup(onSubmitted);
  act(() => result.current.setText('p', 'Do not lose me'));
  await advance(1000);
  failNextSave();
  await act(async () => {
    await result.current.submit();
  });
  expect(onSubmitted).not.toHaveBeenCalled();
  expect(result.current.submitFailed).toBe(true);
  expect(result.current.submitting).toBe(false);
  expect(result.current.attempt.status).toBe('in-progress');
  expect(result.current.attempt.tasks[0]?.text).toBe('Do not lose me');
  expect((await repos.attempts.get('w1'))?.status).toBe('in-progress');

  act(() => result.current.setText('p', 'Do not lose me.'));
  await advance(1000);
  expect((await repos.attempts.get('w1'))?.tasks[0]?.text).toBe('Do not lose me.');
});

it('typing then handing in before the debounce writes one completed save and nothing after', async () => {
  const { result } = setup();
  act(() => result.current.setText('p', 'Last words'));
  await act(async () => {
    await result.current.submit();
  });
  expect(saves).toHaveLength(1);
  expect(saves[0]?.status).toBe('completed');
  expect(saves[0]?.tasks[0]?.text).toBe('Last words');

  await advance(5000);
  await act(async () => {
    window.dispatchEvent(new Event('pagehide'));
    await Promise.resolve();
  });
  expect(saves).toHaveLength(1);
  expect((await repos.attempts.get('w1'))?.status).toBe('completed');
});

it('a save still in flight finishes before the completed save starts', async () => {
  const counting = repos.attempts.save.bind(repos.attempts);
  const order: string[] = [];
  let release: () => void = () => {};
  let first = true;
  repos.attempts.save = async (a) => {
    order.push(`start:${a.status}`);
    if (first) {
      first = false;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    }
    await counting(a);
    order.push(`end:${a.status}`);
  };
  const { result } = setup();
  act(() => result.current.setText('p', 'In flight'));
  await advance(1000);
  expect(order).toEqual(['start:in-progress']);

  let submitted: Promise<void> = Promise.resolve();
  act(() => {
    submitted = result.current.submit();
  });
  await advance(0);
  expect(order).toEqual(['start:in-progress']);

  await act(async () => {
    release();
    await submitted;
  });
  expect(order).toEqual([
    'start:in-progress',
    'end:in-progress',
    'start:completed',
    'end:completed',
  ]);
  const stored = await repos.attempts.get('w1');
  expect(stored?.status).toBe('completed');
  expect(stored?.tasks[0]?.text).toBe('In flight');
});
