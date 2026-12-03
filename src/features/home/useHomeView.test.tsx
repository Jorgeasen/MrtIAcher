import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '../../app/settings/SettingsProvider';
import { ContentProvider } from '../../content/ContentProvider';
import { createContentCatalog, type ContentCatalog } from '../../content/contentCatalog';
import { createLazyVocabulary, createVocabulary, type Vocabulary } from '../../content/vocabulary';
import { VocabularyProvider } from '../../content/VocabularyProvider';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { CRITERION_IDS, type Band, type CriterionId } from '../../domain/grading';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { deckFixture } from '../../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../../test/fixtures/vocabulary/vocabulary';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { attempt } from '../../test/progressFixtures';
import { newMockExam } from '../mock/mockHelpers';
import { headerFromSettings, useHomeView, type HomeView } from './useHomeView';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

interface Options {
  catalog?: ContentCatalog;
  vocabulary?: Vocabulary;
}

function render(
  repos: Repositories,
  { catalog = createContentCatalog({}), vocabulary = createVocabulary({}) }: Options = {},
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>
      <ContentProvider catalog={catalog}>
        <VocabularyProvider vocabulary={vocabulary}>
          <SettingsProvider>{children}</SettingsProvider>
        </VocabularyProvider>
      </ContentProvider>
    </RepositoryProvider>
  );
  return renderHook(() => useHomeView(), { wrapper });
}

async function ready(
  repos: Repositories,
  options?: Options,
): Promise<Extract<HomeView, { phase: 'ready' }>> {
  const { result } = render(repos, options);
  await waitFor(() => expect(result.current.phase).toBe('ready'));
  const view = result.current;
  if (view.phase !== 'ready') throw new Error('not ready');
  return view;
}

it('an empty profile: no data, no mock exam, no marks, nothing due', async () => {
  const view = await ready(createMemoryRepositories());
  expect(view).toMatchObject({
    dueCount: 0,
    focus: 'no-data',
    lastMock: null,
    minPerActivity: 5,
    marks: { reading: null, listening: null, writing: null, speaking: null, mediation: null },
  });
});

describe('headerFromSettings', () => {
  const now = new Date(2026, 11, 3, 15);
  it('the name and the days left to the exam', () => {
    expect(headerFromSettings({ displayName: 'Jorge', examDate: '2026-12-15' }, now)).toEqual({
      name: 'Jorge',
      daysLeft: 12,
    });
  });
  it('without a name or a date: no name and no days', () => {
    expect(headerFromSettings({}, now)).toEqual({ daysLeft: null });
  });
  it('a past date gives no days', () => {
    expect(headerFromSettings({ examDate: '2026-12-02' }, now).daysLeft).toBeNull();
  });
  it('the view does not carry them', async () => {
    const repos = createMemoryRepositories();
    await repos.settings.update({ displayName: 'Jorge', examDate: '2026-12-15' });
    const view = await ready(repos);
    expect(view).not.toHaveProperty('name');
    expect(view).not.toHaveProperty('daysLeft');
  });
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
  // never tried at this level: no mark, not a pending one
  expect(view.marks.writing).toBeNull();
});

it('a skill never tried when the marked ones pass', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(attempt({ id: 'r', activity: 'reading', sectionMark: 8 }));
  const view = await ready(repos);
  expect(view.focus).toEqual({ kind: 'untried', activity: 'listening' });
  expect(view.marks.listening).toBeNull();
});

it('a skill waiting for its marks', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(attempt({ id: 'r', activity: 'reading', sectionMark: 8 }));
  await repos.attempts.save(attempt({ id: 'l', activity: 'listening', sectionMark: 8 }));
  await repos.attempts.save(attempt({ id: 'w', activity: 'writing', tasks: [] }));
  const view = await ready(repos);
  expect(view.focus).toEqual({ kind: 'pending', activity: 'writing' });
  expect(view.marks.writing).toBe('pending');
  expect(view.marks.speaking).toBeNull();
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

/** A graded task where every criterion has the band `value` (only the task's own ones count). */
function graded(taskId: string, value: Band) {
  const marks: Partial<Record<CriterionId, Band>> = {};
  for (const id of CRITERION_IDS) marks[id] = value;
  return { taskId, answers: {}, plays: 0, grading: { status: 'graded' as const, marks } };
}

it('every skill at or above the pass mark and the mean too: all good', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(attempt({ id: 'r', activity: 'reading', sectionMark: 8 }));
  await repos.attempts.save(attempt({ id: 'l', activity: 'listening', sectionMark: 8 }));
  await repos.attempts.save(
    attempt({
      id: 'w',
      activity: 'writing',
      tasks: [
        graded('b1-writing-written-production-0001', 8),
        graded('b1-writing-written-coproduction-mediation-0001', 8),
      ],
    }),
  );
  await repos.attempts.save(
    attempt({
      id: 's',
      activity: 'speaking',
      tasks: [
        graded('b1-speaking-oral-monologue-0001', 8),
        graded('b1-speaking-oral-dialogue-0001', 8),
        graded('b1-mediation-oral-mediation-0001', 8),
      ],
    }),
  );
  const view = await ready(repos, {
    catalog: createContentCatalog({ ...speakingFixtureFiles, ...writingFixtureFiles }),
  });
  for (const mark of Object.values(view.marks)) expect(mark).toBeGreaterThanOrEqual(5);
  expect(view.focus).toBe('all-good');
});

it('a deck that fails to load keeps the page and offers a retry for the cards due', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const deck = deckFixture();
  let calls = 0;
  const vocabulary = createLazyVocabulary({
    index: vocabularyOf(deck).listDecks('B1'),
    loaders: {
      [`/content/b1/vocabulary/${deck.id}.json`]: () => {
        calls += 1;
        return calls === 1 ? Promise.reject(new Error('Failed to fetch')) : Promise.resolve(deck);
      },
    },
  });
  const repos = createMemoryRepositories();
  await repos.settings.update({ vocab: { activeTopics: { B1: ['work'] } } });
  const { result } = render(repos, { vocabulary });
  await waitFor(() => {
    const view = result.current;
    expect(view.phase === 'ready' && view.dueCount).toBe('error');
  });
  const view = result.current;
  if (view.phase !== 'ready' || !view.dueRetry) throw new Error('no retry');
  const { dueRetry } = view;
  act(() => dueRetry());
  await waitFor(() => {
    const next = result.current;
    expect(next.phase === 'ready' && next.dueCount).toBe(2);
  });
});
