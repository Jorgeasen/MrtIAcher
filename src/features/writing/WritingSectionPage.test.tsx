import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { renderRoute } from '../../test/renderRoute';
import { WritingSectionPage } from './WritingSectionPage';

const catalog = createContentCatalog(writingFixtureFiles);
const T0 = new Date('2026-12-02T10:00:00Z').getTime();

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

function open(repos: Repositories = createMemoryRepositories(), path = '/writing/section') {
  return renderRoute({
    path,
    routes: { '/writing/section': <WritingSectionPage /> },
    catalog,
    repos,
  });
}

async function start(paper = false) {
  const view = open();
  expect(await screen.findByText(/60 minutes, 2 tasks/)).toBeInTheDocument();
  if (paper) await userEvent.click(screen.getByRole('checkbox', { name: "I'll write on paper" }));
  await userEvent.click(screen.getByRole('button', { name: 'Start section' }));
  await screen.findByText(/Task 1 of 2/);
  return view;
}

it('runs both tasks with the 60-minute clock and hands in what was written when time is up', async () => {
  const { repos } = await start();
  expect(screen.getByText('Time left: 60:00')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'A new hobby' })).toBeInTheDocument();
  await userEvent.type(screen.getByRole('textbox', { name: 'Your answer' }), 'My hobby is chess');
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('heading', { name: 'Getting to the city centre' })).toBeInTheDocument();
  await userEvent.type(screen.getByRole('textbox', { name: 'Your answer' }), 'Hi Sam');
  expect(screen.getByText('2 words · target 100–125')).toBeInTheDocument();

  advance(60 * 60_000 + 1000);
  const location = await screen.findByTestId('location');
  const [done] = await repos.attempts.listRecent('writing', 1);
  expect(location).toHaveTextContent(`/writing/attempt/${done?.id}`);
  expect(done?.mode).toBe('section');
  expect(done?.status).toBe('completed');
  expect(done?.timedOut).toBe(true);
  expect(done?.deadlineAt).toBe(T0 + 60 * 60_000);
  expect(done?.tasks.map((t) => [t.taskId, t.text, t.medium, t.grading?.status])).toEqual([
    ['b1-writing-written-production-0001', 'My hobby is chess', 'typed', 'pending'],
    ['b1-writing-written-coproduction-mediation-0001', 'Hi Sam', 'typed', 'pending'],
  ]);
});

it('hands in on request after confirmation', async () => {
  const { repos } = await start();
  await userEvent.type(screen.getByRole('textbox', { name: 'Your answer' }), 'Short');
  await userEvent.click(screen.getByRole('button', { name: 'Hand in' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, hand in' }));
  const location = await screen.findByTestId('location');
  const [done] = await repos.attempts.listRecent('writing', 1);
  expect(location).toHaveTextContent(`/writing/attempt/${done?.id}`);
  expect(done?.timedOut).toBeFalsy();
  expect(done?.tasks[0]?.text).toBe('Short');
});

it('applies one paper choice to both tasks', async () => {
  const { repos } = await start(true);
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.getByText(/Write your answer by hand/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  const current = await repos.attempts.getInProgress('writing');
  expect(current?.tasks.map((t) => t.medium)).toEqual(['paper', 'paper']);
});

it('takes the paper choice from the Writing home', async () => {
  open(createMemoryRepositories(), '/writing/section?medium=paper');
  expect(await screen.findByRole('checkbox', { name: "I'll write on paper" })).toBeChecked();
});

it('keeps the text and the clock when the page is reloaded in the middle', async () => {
  const repos = createMemoryRepositories();
  const first = open(repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await userEvent.type(
    await screen.findByRole('textbox', { name: 'Your answer' }),
    'Not lost on reload',
  );
  await act(async () => {
    first.unmount();
    await Promise.resolve();
  });

  vi.setSystemTime(T0 + 10 * 60_000);
  open(repos);
  expect(await screen.findByText(/section in progress/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('Time left: 50:00')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveValue('Not lost on reload');
});

it('hands in the saved text when reopened after the deadline', async () => {
  const repos = createMemoryRepositories();
  const first = open(repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), 'Saved');
  await act(async () => {
    first.unmount();
    await Promise.resolve();
  });

  vi.setSystemTime(T0 + 61 * 60_000);
  open(repos);
  const location = await screen.findByTestId('location');
  const [done] = await repos.attempts.listRecent('writing', 1);
  expect(location).toHaveTextContent(`/writing/attempt/${done?.id}`);
  expect(done?.timedOut).toBe(true);
  expect(done?.tasks[0]?.text).toBe('Saved');
});

it('uses the B2 section time', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ targetLevel: 'B2' });
  open(repos);
  expect(await screen.findByText(/75 minutes, 2 tasks/)).toBeInTheDocument();
});

it('offers to continue or discard a practice task in progress', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save({
    id: 'p1',
    mode: 'task',
    level: 'B1',
    activity: 'writing',
    status: 'in-progress',
    startedAt: T0,
    tasks: [
      {
        taskId: 'b1-writing-written-production-0001',
        answers: {},
        plays: 0,
        text: 'x',
        medium: 'typed',
      },
    ],
  });
  open(repos);
  expect(await screen.findByText(/already have a task in progress/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Discard and start new' }));
  expect((await repos.attempts.get('p1'))?.status).toBe('in-progress');
  await userEvent.click(screen.getByRole('button', { name: 'Keep writing' }));
  expect((await repos.attempts.get('p1'))?.status).toBe('in-progress');
  await userEvent.click(screen.getByRole('button', { name: 'Discard and start new' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, discard' }));
  expect(await screen.findByRole('button', { name: 'Start section' })).toBeInTheDocument();
  expect((await repos.attempts.get('p1'))?.status).toBe('abandoned');
});
