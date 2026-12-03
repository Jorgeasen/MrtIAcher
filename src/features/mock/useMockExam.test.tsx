import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { SettingsProvider } from '../../app/settings/SettingsProvider';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { newMockExam, withStepAttempt } from './mockHelpers';
import { useMockExam, useMockStep, useOpenMock } from './useMockExam';

const T0 = new Date('2026-12-03T10:00:00Z').getTime();

function wrapperFor(repos: Repositories) {
  return ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>
      <SettingsProvider>
        <MemoryRouter>{children}</MemoryRouter>
      </SettingsProvider>
    </RepositoryProvider>
  );
}

function sectionAttempt(over: Partial<Attempt>): Attempt {
  return {
    id: 'a1',
    mode: 'section',
    level: 'B1',
    activity: 'reading',
    status: 'in-progress',
    startedAt: T0,
    tasks: [],
    mockExamId: 'm1',
    ...over,
  };
}

it('starts a written mock with the four steps and refuses a second open one', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ targetLevel: 'B2' });
  const { result } = renderHook(() => useOpenMock(), { wrapper: wrapperFor(repos) });
  await waitFor(() => expect(result.current.view.phase).toBe('ready'));
  expect(result.current.view).toEqual({ phase: 'ready', open: undefined });

  let started: Awaited<ReturnType<typeof result.current.start>>;
  await act(async () => {
    started = await result.current.start();
  });
  expect(started).toMatchObject({ level: 'B2', status: 'written', current: 0 });
  expect(started?.steps.map((s) => s.activity)).toEqual([
    'reading',
    'listening',
    'writing',
    'speaking',
  ]);
  expect(await repos.mockExams.getOpen()).toEqual(started);
  expect(result.current.view).toEqual({ phase: 'ready', open: started });

  let second: Awaited<ReturnType<typeof result.current.start>>;
  await act(async () => {
    second = await result.current.start();
  });
  expect(second).toBeUndefined();
  expect(await repos.mockExams.listRecent(10)).toHaveLength(1);
});

it('abandons the open mock and its section in progress', async () => {
  const repos = createMemoryRepositories();
  const mock = withStepAttempt(newMockExam('B1', T0, 'm1'), 0, 'a1');
  await repos.mockExams.save(mock);
  await repos.attempts.save(sectionAttempt({}));
  const { result } = renderHook(() => useOpenMock(), { wrapper: wrapperFor(repos) });
  await waitFor(() => expect(result.current.view).toEqual({ phase: 'ready', open: mock }));

  await act(async () => {
    await result.current.abandon(mock);
  });
  expect((await repos.mockExams.get('m1'))?.status).toBe('abandoned');
  expect((await repos.attempts.get('a1'))?.status).toBe('abandoned');
  expect(result.current.view).toEqual({ phase: 'ready', open: undefined });
});

it('loads a mock with the attempt of its current step', async () => {
  const repos = createMemoryRepositories();
  const mock = withStepAttempt(newMockExam('B1', T0, 'm1'), 0, 'a1');
  await repos.mockExams.save(mock);
  await repos.attempts.save(sectionAttempt({ status: 'abandoned' }));
  const { result } = renderHook(() => useMockExam('m1'), { wrapper: wrapperFor(repos) });
  await waitFor(() => expect(result.current.view.phase).toBe('ready'));
  expect(result.current.view).toMatchObject({
    mock,
    stepAttempt: { id: 'a1', status: 'abandoned' },
  });
});

it('says when the mock does not exist', async () => {
  const repos = createMemoryRepositories();
  const { result } = renderHook(() => useMockExam('nope'), { wrapper: wrapperFor(repos) });
  await waitFor(() => expect(result.current.view.phase).toBe('notFound'));
});

it('advances a step whose section was handed in but not recorded in the mock', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save(withStepAttempt(newMockExam('B1', T0, 'm1'), 0, 'a1'));
  await repos.attempts.save(sectionAttempt({ status: 'completed' }));
  const { result } = renderHook(() => useMockExam('m1'), { wrapper: wrapperFor(repos) });
  await waitFor(() => expect(result.current.view.phase).toBe('ready'));
  expect(result.current.view).toMatchObject({ mock: { current: 1 }, stepAttempt: undefined });
  expect((await repos.mockExams.get('m1'))?.current).toBe(1);
});

it('counts a step as not taken, offers the oral part and leaves it for another day', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save({ ...newMockExam('B1', T0, 'm1'), current: 2 });
  const { result } = renderHook(() => useMockExam('m1'), { wrapper: wrapperFor(repos) });
  await waitFor(() => expect(result.current.view.phase).toBe('ready'));

  await act(async () => {
    await result.current.countAbsent();
  });
  const pending = await repos.mockExams.get('m1');
  expect(pending?.status).toBe('oral-pending');
  expect(pending?.steps[2]).toEqual({ activity: 'writing', absent: true });
  expect(result.current.view).toMatchObject({ mock: { status: 'oral-pending', current: 3 } });

  await act(async () => {
    expect(await result.current.startOral()).toBe(true);
  });
  expect((await repos.mockExams.get('m1'))?.status).toBe('oral');
});

it('completes the mock when speaking is counted as not taken', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save({ ...newMockExam('B1', T0, 'm1'), current: 3, status: 'oral' });
  const { result } = renderHook(() => useMockExam('m1'), { wrapper: wrapperFor(repos) });
  await waitFor(() => expect(result.current.view.phase).toBe('ready'));
  await act(async () => {
    await result.current.countAbsent();
  });
  const done = await repos.mockExams.get('m1');
  expect(done?.status).toBe('completed');
  expect(done?.finishedAt).toBeDefined();
});

async function stepHook(repos: Repositories, index = '0') {
  const view = renderHook(() => useMockStep('m1', index), { wrapper: wrapperFor(repos) });
  await waitFor(() => expect(view.result.current.view.phase).not.toBe('loading'));
  return view;
}

it('records a slow start before the hand-in reads the mock, so the hand-in is not undone', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save(newMockExam('B1', T0, 'm1'));
  const { result } = await stepHook(repos);
  const realSave = repos.mockExams.save.bind(repos.mockExams);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let first = true;
  repos.mockExams.save = async (mock) => {
    if (first) {
      first = false;
      await gate;
    }
    return realSave(mock);
  };

  const done = sectionAttempt({ status: 'completed' });
  act(() => {
    result.current.mode?.onStarted(sectionAttempt({}));
    result.current.mode?.onFinished(done);
  });
  release();
  await waitFor(async () => expect((await repos.mockExams.get('m1'))?.current).toBe(1));
  await act(() => Promise.resolve());
  const after = await repos.mockExams.get('m1');
  expect(after?.current).toBe(1);
  expect(after?.steps[0]).toEqual({ activity: 'reading', attemptId: 'a1' });
});

it('advances only once when the hand-in is reported twice', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save(newMockExam('B1', T0, 'm1'));
  const { result } = await stepHook(repos);
  const done = sectionAttempt({ status: 'completed' });
  act(() => {
    result.current.mode?.onFinished(done);
    result.current.mode?.onFinished(done);
  });
  await waitFor(async () => expect((await repos.mockExams.get('m1'))?.current).toBe(1));
  await act(() => Promise.resolve());
  const after = await repos.mockExams.get('m1');
  expect(after?.current).toBe(1);
  expect(after?.steps[1]).toEqual({ activity: 'listening' });
});

it('does not open again a step whose section was already handed in', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save(withStepAttempt(newMockExam('B1', T0, 'm1'), 0, 'a1'));
  await repos.attempts.save(sectionAttempt({ status: 'completed' }));
  const { result } = await stepHook(repos);
  expect(result.current.view.phase).toBe('closed');
  expect(result.current.mode).toBeUndefined();
});
