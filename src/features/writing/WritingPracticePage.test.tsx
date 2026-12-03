import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { renderRoute } from '../../test/renderRoute';
import { WritingPracticePage } from './WritingPracticePage';

const catalog = createContentCatalog(writingFixtureFiles);
const PRODUCTION = 'b1-writing-written-production-0001';
const COPRODUCTION = 'b1-writing-written-coproduction-mediation-0001';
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

function open(id: string, repos: Repositories = createMemoryRepositories(), search = '') {
  return renderRoute({
    path: `/writing/practice/${id}${search}`,
    routes: { '/writing/practice/:taskId': <WritingPracticePage /> },
    catalog,
    repos,
  });
}

it("has the task's title as the page's only h1, with its crumb and chips", async () => {
  open(PRODUCTION);
  await screen.findByRole('textbox', { name: 'Your answer' });
  const headings = screen.getAllByRole('heading', { level: 1 });
  expect(headings).toHaveLength(1);
  expect(headings[0]).toHaveTextContent('A new hobby');
  expect(screen.getByText('Writing · Part 1')).toBeInTheDocument();
  expect(screen.getByText('125–150 words')).toBeInTheDocument();
});

it('writes a task without a clock and hands it in after confirmation', async () => {
  const { repos } = open(PRODUCTION);
  const box = await screen.findByRole('textbox', { name: 'Your answer' });
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  expect(screen.getByText('0 words · target 125–150')).toBeInTheDocument();
  await userEvent.type(box, 'I started climbing last year');
  expect(screen.getByText('5 words · target 125–150')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Hand in' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, hand in' }));

  const location = await screen.findByTestId('location');
  const [done] = await repos.attempts.listRecent('writing', 1);
  expect(location).toHaveTextContent(`/writing/attempt/${done?.id}`);
  expect(done?.mode).toBe('task');
  expect(done?.tasks).toEqual([
    {
      taskId: PRODUCTION,
      answers: {},
      plays: 0,
      text: 'I started climbing last year',
      medium: 'typed',
      grading: { status: 'pending', marks: {} },
    },
  ]);
});

it('times itself on request with half the section time, without handing in', async () => {
  const { repos } = open(COPRODUCTION);
  await screen.findByRole('textbox', { name: 'Your answer' });
  await userEvent.click(screen.getByRole('checkbox', { name: 'Time myself (30 min)' }));
  expect(screen.getByText('Time left: 30:00')).toBeInTheDocument();
  advance(31 * 60_000);
  expect(await screen.findByText(/Time's up\. Keep writing/)).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Your answer' })).toBeEnabled();
  expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  expect((await repos.attempts.getInProgress('writing'))?.status).toBe('in-progress');

  await userEvent.click(screen.getByRole('checkbox', { name: 'Time myself (30 min)' }));
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();
});

it('writes on paper when chosen on the Writing home', async () => {
  const { repos } = open(PRODUCTION, createMemoryRepositories(), '?medium=paper');
  expect(await screen.findByText(/Write your answer by hand/)).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect((await repos.attempts.getInProgress('writing'))?.tasks[0]?.medium).toBe('paper');
});

it('keeps the text after a reload', async () => {
  const repos = createMemoryRepositories();
  const first = open(PRODUCTION, repos);
  await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), 'Still here');
  await act(async () => {
    first.unmount();
    await Promise.resolve();
  });
  open(PRODUCTION, repos);
  expect(await screen.findByRole('textbox', { name: 'Your answer' })).toHaveValue('Still here');
});

it('warns when the text cannot be saved and keeps it on screen', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { repos } = open(PRODUCTION);
  const box = await screen.findByRole('textbox', { name: 'Your answer' });
  repos.attempts.save = () => Promise.reject(new Error('quota'));
  await userEvent.type(box, 'Words');
  act(() => {
    window.dispatchEvent(new Event('pagehide'));
  });
  expect(await screen.findByText(/could not be saved on this device/)).toBeInTheDocument();
  expect(box).toHaveValue('Words');
});

it('offers to continue or discard another task in progress', async () => {
  const repos = createMemoryRepositories();
  open(PRODUCTION, repos);
  await screen.findByRole('textbox', { name: 'Your answer' });
  open(COPRODUCTION, repos);
  expect(await screen.findByText(/already have a task in progress/)).toBeInTheDocument();
});

it('asks before discarding the task in progress to start another', async () => {
  const repos = createMemoryRepositories();
  open(PRODUCTION, repos);
  await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), 'Words');
  act(() => {
    window.dispatchEvent(new Event('pagehide'));
  });
  const current = await repos.attempts.getInProgress('writing');
  open(COPRODUCTION, repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Discard and start new' }));
  expect((await repos.attempts.get(current?.id ?? ''))?.status).toBe('in-progress');
  await userEvent.click(screen.getByRole('button', { name: 'Keep writing' }));
  expect((await repos.attempts.get(current?.id ?? ''))?.status).toBe('in-progress');
  await userEvent.click(screen.getByRole('button', { name: 'Discard and start new' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, discard' }));
  await vi.waitFor(async () =>
    expect((await repos.attempts.get(current?.id ?? ''))?.status).toBe('abandoned'),
  );
});

it('says when the task does not exist', async () => {
  open('b1-writing-written-production-9999');
  expect(await screen.findByText('This task was not found')).toBeInTheDocument();
});
