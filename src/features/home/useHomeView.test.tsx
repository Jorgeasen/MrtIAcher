import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsProvider } from '../../app/settings/SettingsProvider';
import { ContentProvider } from '../../content/ContentProvider';
import { createContentCatalog } from '../../content/contentCatalog';
import { createVocabulary } from '../../content/vocabulary';
import { VocabularyProvider } from '../../content/VocabularyProvider';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { attempt } from '../../test/progressFixtures';
import { newMockExam } from '../mock/mockHelpers';
import { useHomeView, type HomeView } from './useHomeView';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function render(repos: Repositories) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>
      <ContentProvider catalog={createContentCatalog({})}>
        <VocabularyProvider vocabulary={createVocabulary({})}>
          <SettingsProvider>{children}</SettingsProvider>
        </VocabularyProvider>
      </ContentProvider>
    </RepositoryProvider>
  );
  return renderHook(() => useHomeView(), { wrapper });
}

async function ready(repos: Repositories): Promise<Extract<HomeView, { phase: 'ready' }>> {
  const { result } = render(repos);
  await waitFor(() => expect(result.current.phase).toBe('ready'));
  const view = result.current;
  if (view.phase !== 'ready') throw new Error('not ready');
  return view;
}

it('an empty profile: no data, no mock exam, no marks, nothing due', async () => {
  const view = await ready(createMemoryRepositories());
  expect(view).toMatchObject({
    daysLeft: null,
    dueCount: 0,
    focus: 'no-data',
    lastMock: null,
    minPerActivity: 5,
    marks: { reading: null, listening: null, writing: null, speaking: null, mediation: null },
  });
  expect(view.name).toBeUndefined();
});

it('reads the name and the days left from the settings', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 3, 15));
  const repos = createMemoryRepositories();
  await repos.settings.update({ displayName: 'Jorge', examDate: '2026-12-15' });
  const view = await ready(repos);
  expect(view.name).toBe('Jorge');
  expect(view.daysLeft).toBe(12);
});

it('the weakest skill below the pass mark, and the marks of the target level', async () => {
  const repos = createMemoryRepositories();
  const now = Date.now();
  await repos.attempts.save(
    attempt({ id: 'r', activity: 'reading', sectionMark: 8, finishedAt: now }),
  );
  await repos.attempts.save(
    attempt({ id: 'l', activity: 'listening', sectionMark: 3.5, finishedAt: now }),
  );
  await repos.attempts.save(
    attempt({ id: 'x', activity: 'reading', level: 'B2', sectionMark: 1, finishedAt: now }),
  );
  const view = await ready(repos);
  expect(view.focus).toEqual({ kind: 'low', activity: 'listening' });
  expect(view.marks.reading).toBe(8);
  expect(view.marks.listening).toBe(3.5);
  expect(view.marks.writing).toBe('pending');
});

it('a skill waiting for its marks when the marked ones pass', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(attempt({ id: 'r', activity: 'reading', sectionMark: 8 }));
  const view = await ready(repos);
  expect(view.focus).toEqual({ kind: 'pending', activity: 'listening' });
});

it('the newest mock exam of the level that was not abandoned', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save({ ...newMockExam('B1', 1_000, 'old'), status: 'completed' });
  await repos.mockExams.save(newMockExam('B1', 2_000, 'open'));
  await repos.mockExams.save({ ...newMockExam('B1', 3_000, 'gone'), status: 'abandoned' });
  await repos.mockExams.save(newMockExam('B2', 4_000, 'b2'));
  const view = await ready(repos);
  expect(view.lastMock).toEqual({ status: 'in-progress', id: 'open' });
});

it('a finished mock exam with its outcome', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(attempt({ id: 'r1', activity: 'reading', sectionMark: 3 }));
  await repos.mockExams.save({
    ...newMockExam('B1', 1_000, 'm1'),
    status: 'completed',
    current: 3,
    finishedAt: 5_000,
    steps: [
      { activity: 'reading', attemptId: 'r1' },
      { activity: 'listening', absent: true },
      { activity: 'writing', absent: true },
      { activity: 'speaking', absent: true },
    ],
  });
  const view = await ready(repos);
  expect(view.lastMock).toEqual({ status: 'completed', id: 'm1', passed: false });
});

it('a finished mock exam still waiting for marks', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(attempt({ id: 'r1', activity: 'reading', sectionMark: 8 }));
  await repos.mockExams.save({
    ...newMockExam('B1', 1_000, 'm1'),
    status: 'completed',
    current: 3,
    finishedAt: 5_000,
    steps: [
      { activity: 'reading', attemptId: 'r1' },
      { activity: 'listening' },
      { activity: 'writing' },
      { activity: 'speaking' },
    ],
  });
  const view = await ready(repos);
  expect(view.lastMock).toEqual({ status: 'completed', id: 'm1', passed: 'pending' });
});

it('a load failure offers a retry that reads everything again', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const repos = createMemoryRepositories();
  const listRecent = vi.spyOn(repos.mockExams, 'listRecent');
  listRecent.mockRejectedValueOnce(new Error('broken'));
  const { result } = render(repos);
  await waitFor(() => expect(result.current.phase).toBe('error'));
  const view = result.current;
  if (view.phase !== 'error') throw new Error('no error');
  act(() => view.retry());
  await waitFor(() => expect(result.current.phase).toBe('ready'));
  expect(listRecent).toHaveBeenCalledTimes(2);
});
