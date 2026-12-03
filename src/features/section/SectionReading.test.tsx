import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createContentCatalog, createLazyContentCatalog } from '../../content/contentCatalog';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { fixtureFiles } from '../../test/fixtures/content';
import { renderApp } from '../../test/renderApp';
import { newSectionAttempt } from './sectionHelpers';

const catalog = createContentCatalog(fixtureFiles);
const T0 = new Date('2026-12-01T10:00:00Z').getTime();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

async function startReading() {
  window.location.hash = '#/reading/section';
  const view = renderApp({ catalog });
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  return view;
}

async function answerMatching() {
  const keys = { '1': 'A', '2': 'C', '3': 'F', '4': 'D', '5': 'E', '6': 'B' };
  for (const [id, option] of Object.entries(keys)) {
    await userEvent.selectOptions(screen.getByLabelText(`Item ${id}`), option);
  }
}

it('has one h1, the title of the task on screen, under a crumb with its number', async () => {
  await startReading();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  const first = screen.getByRole('heading', { level: 1 }).textContent;
  expect(screen.getByText('Reading · Task 1 of 3')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.getByText('Reading · Task 2 of 3')).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe(first);
});

it('answers, submits with confirmation and shows N/26, the penalties and the mark', async () => {
  const { repos } = await startReading();
  expect(screen.getByText('Time left: 60:00')).toBeInTheDocument();
  await answerMatching();
  await userEvent.click(screen.getByRole('button', { name: 'Submit section' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, submit' }));

  expect(await screen.findByText('6/26')).toBeInTheDocument();
  expect(screen.getByText('Correct answers: 6 · Penalties: 0')).toBeInTheDocument();
  expect(screen.getByText('Mark: 2.3 / 10')).toBeInTheDocument();
  expect(screen.getByText('Below 5')).toBeInTheDocument();
  expect(screen.queryByText("Time's up")).not.toBeInTheDocument();
  const [done] = await repos.attempts.listRecent('reading', 1);
  expect(done?.status).toBe('completed');
  expect(done?.sectionMark).toBe(2.3);
  expect(done?.timedOut).toBeFalsy();
  expect(done?.deadlineAt).toBe(T0 + 60 * 60_000);
});

it('submits automatically with timedOut when the clock expires', async () => {
  const { repos } = await startReading();
  await answerMatching();
  advance(60 * 60_000 + 1000);
  expect(await screen.findByText("Time's up")).toBeInTheDocument();
  expect(await screen.findByText('6/26')).toBeInTheDocument();
  const [done] = await repos.attempts.listRecent('reading', 1);
  expect(done?.status).toBe('completed');
  expect(done?.timedOut).toBe(true);
});

it('keeps the clock and the answers when the app is closed and reopened', async () => {
  const repos = createMemoryRepositories();
  window.location.hash = '#/reading/section';
  const first = renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  await userEvent.selectOptions(screen.getByLabelText('Item 1'), 'A');
  first.unmount();

  vi.setSystemTime(T0 + 10 * 60_000);
  renderApp({ catalog, repos });
  expect(await screen.findByText(/section in progress/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('Time left: 50:00')).toBeInTheDocument();
  expect(screen.getByLabelText('Item 1')).toHaveValue('A');
});

it('says time is up and submits when coming back after the deadline', async () => {
  const repos = createMemoryRepositories();
  window.location.hash = '#/reading/section';
  const first = renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  await userEvent.selectOptions(screen.getByLabelText('Item 1'), 'A');
  first.unmount();

  vi.setSystemTime(T0 + 61 * 60_000);
  renderApp({ catalog, repos });
  expect(await screen.findByText("Time's up")).toBeInTheDocument();
  const [done] = await repos.attempts.listRecent('reading', 1);
  expect(done?.timedOut).toBe(true);
});

it('only warns when an answer cannot be saved: no submit, still in progress, next change saves all', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { repos } = await startReading();
  await userEvent.selectOptions(screen.getByLabelText('Item 1'), 'A');
  const realSave = repos.attempts.save.bind(repos.attempts);
  repos.attempts.save = () => {
    repos.attempts.save = realSave;
    return Promise.reject(new Error('quota'));
  };
  await userEvent.selectOptions(screen.getByLabelText('Item 2'), 'C');
  expect(await screen.findByText('Your last change could not be saved')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  expect((await repos.attempts.getInProgress('reading'))?.status).toBe('in-progress');
  expect(await repos.attempts.listRecent('reading', 1)).toHaveLength(0);

  await userEvent.selectOptions(screen.getByLabelText('Item 3'), 'F');
  const stored = await repos.attempts.getInProgress('reading');
  expect(stored?.tasks[0]?.answers).toEqual({ '1': 'A', '2': 'C', '3': 'F' });
  expect(screen.queryByText('Your last change could not be saved')).not.toBeInTheDocument();
});

it('shows a submit-specific error when handing in fails, and retry submits', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { repos } = await startReading();
  await userEvent.selectOptions(screen.getByLabelText('Item 1'), 'A');
  const realSave = repos.attempts.save.bind(repos.attempts);
  repos.attempts.save = () => {
    repos.attempts.save = realSave;
    return Promise.reject(new Error('quota'));
  };
  await userEvent.click(screen.getByRole('button', { name: 'Submit section' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, submit' }));
  expect(await screen.findByText('Your answers could not be handed in')).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText('Item 2'), 'C');
  const stored = await repos.attempts.getInProgress('reading');
  expect(stored?.status).toBe('in-progress');
  expect(stored?.sectionMark).toBeUndefined();
  expect(stored?.tasks[0]?.answers).toEqual({ '1': 'A', '2': 'C' });

  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(/\/26/)).toBeInTheDocument();
  expect((await repos.attempts.listRecent('reading', 1))[0]?.status).toBe('completed');
});

it('navigates between the three tasks', async () => {
  await startReading();
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByLabelText('Gap 1')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  const group = (await screen.findAllByRole('radiogroup'))[0] as HTMLElement;
  expect(within(group).getAllByRole('radio').length).toBeGreaterThan(0);
  await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
  expect(await screen.findByLabelText('Gap 1')).toBeInTheDocument();
});

it('asks before replacing a practice attempt in progress and abandons it on discard', async () => {
  const repos = createMemoryRepositories();
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const first = renderApp({ catalog, repos });
  await screen.findByLabelText('Item 1');
  const old = await repos.attempts.getInProgress('reading');
  first.unmount();

  window.location.hash = '#/reading/section';
  renderApp({ catalog, repos });
  expect(await screen.findByText(/task in progress/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Discard and start new' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  expect((await repos.attempts.get(old!.id))?.status).toBe('abandoned');
  expect((await repos.attempts.getInProgress('reading'))?.mode).toBe('section');
});

it('does not repeat tasks across two consecutive sections when alternatives exist', async () => {
  const files = structuredClone(fixtureFiles) as Record<string, Record<string, unknown>>;
  for (const id of [
    'b1-reading-matching-0001',
    'b1-reading-gapped-text-0001',
    'b1-reading-multiple-choice-0001',
  ]) {
    const base = files[`/content/b1/reading/${id}.json`] as Record<string, unknown>;
    const copy = id.replace('0001', '0009');
    files[`/content/b1/reading/${copy}.json`] = { ...structuredClone(base), id: copy };
  }
  const twoCatalog = createContentCatalog(files);
  const repos = createMemoryRepositories();

  async function runOnce() {
    window.location.hash = '#/reading/section';
    const view = renderApp({ catalog: twoCatalog, repos });
    await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
    await screen.findAllByLabelText(/Item|Gap|Answer/);
    await userEvent.click(screen.getByRole('button', { name: 'Submit section' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, submit' }));
    await screen.findByText(/\/26/);
    view.unmount();
    const [done] = await repos.attempts.listRecent('reading', 1);
    return done?.tasks.map((t) => t.taskId) ?? [];
  }
  const first = await runOnce();
  vi.setSystemTime(T0 + 1000);
  const second = await runOnce();
  expect(first).toHaveLength(3);
  expect(second.filter((id) => first.includes(id))).toEqual([]);
});

it('a loose section ignores a mock exam section of the same activity in progress', async () => {
  const repos = createMemoryRepositories();
  const mockSection = {
    ...newSectionAttempt('B1', 'reading', ['b1-reading-matching-0001'], T0 - 60_000),
    mockExamId: 'm1',
  };
  await repos.attempts.save(mockSection);
  window.location.hash = '#/reading/section';
  renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByLabelText('Item 1');
  expect(screen.queryByText(/section in progress/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/already have a task in progress/)).not.toBeInTheDocument();
  expect(await repos.attempts.get(mockSection.id)).toEqual(mockSection);
  expect((await repos.attempts.getInProgress('reading'))?.id).not.toBe(mockSection.id);
});

it('a section to resume whose tasks fail to load still offers Discard, and Retry recovers', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const id = 'b1-reading-matching-0001';
  const path = `/content/b1/reading/${id}.json`;
  const ref = catalog.findRef(id);
  if (!ref) throw new Error('fixture');
  let calls = 0;
  const flaky = createLazyContentCatalog({
    index: [ref],
    loaders: {
      [path]: () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(new Error('Failed to fetch'))
          : Promise.resolve(fixtureFiles[path]);
      },
    },
  });
  const repos = createMemoryRepositories();
  await repos.attempts.save(newSectionAttempt('B1', 'reading', [id], T0));
  window.location.hash = '#/reading/section';
  renderApp({ catalog: flaky, repos });
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this content');
  expect(screen.getByRole('button', { name: 'Discard' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('button', { name: 'Continue' })).toBeInTheDocument();
  expect(screen.getByText(/You have a section in progress/)).toBeInTheDocument();
});
