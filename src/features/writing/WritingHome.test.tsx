import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt, TaskAttempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Band } from '../../domain/grading';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { renderApp } from '../../test/renderApp';

const catalog = createContentCatalog(writingFixtureFiles);
const PRODUCTION = 'b1-writing-written-production-0001';
const COPRODUCTION = 'b1-writing-written-coproduction-mediation-0001';

function entry(taskId: string, band?: Band): TaskAttempt {
  return {
    taskId,
    answers: {},
    plays: 0,
    text: 'text',
    medium: 'typed',
    grading:
      band === undefined
        ? { status: 'pending', marks: {} }
        : {
            status: 'graded',
            marks: { 'task-fulfilment': band, organisation: band, range: band, accuracy: band },
          },
  };
}

function done(id: string, mode: Attempt['mode'], tasks: TaskAttempt[], finishedAt: number) {
  const attempt: Attempt = {
    id,
    mode,
    level: 'B1',
    activity: 'writing',
    status: 'completed',
    startedAt: finishedAt - 1000,
    finishedAt,
    tasks,
  };
  return attempt;
}

it('shows "coming soon" when the level has no writing content', async () => {
  window.location.hash = '#/writing';
  renderApp();
  expect(await screen.findByText('Coming soon')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Surprise me' })).not.toBeInTheDocument();
});

it('offers practice by task type, surprise me and the full section', async () => {
  window.location.hash = '#/writing';
  renderApp({ catalog });
  expect(await screen.findByRole('heading', { name: 'Writing' })).toBeInTheDocument();
  expect(screen.getByText('Level: B1')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Production' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Coproduction and mediation' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Surprise me' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Full section (60 min)' })).toHaveAttribute(
    'href',
    '#/writing/section',
  );
  expect(screen.getByRole('checkbox', { name: "I'll write on paper" })).not.toBeChecked();
});

it('starts a practice task typed by default', async () => {
  window.location.hash = '#/writing';
  renderApp({ catalog });
  await userEvent.click(await screen.findByRole('button', { name: 'Production' }));
  expect(await screen.findByRole('textbox', { name: 'Your answer' })).toBeInTheDocument();
  expect(window.location.hash).toBe(`#/writing/practice/${PRODUCTION}`);
});

it('carries the paper choice to the practice task and to the section', async () => {
  window.location.hash = '#/writing';
  renderApp({ catalog });
  await userEvent.click(await screen.findByRole('checkbox', { name: "I'll write on paper" }));
  expect(screen.getByRole('link', { name: 'Full section (60 min)' })).toHaveAttribute(
    'href',
    '#/writing/section?medium=paper',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Coproduction and mediation' }));
  expect(await screen.findByText(/Write your answer by hand/)).toBeInTheDocument();
  expect(window.location.hash).toBe(`#/writing/practice/${COPRODUCTION}?medium=paper`);
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

it('lists the latest attempts with their state and a link to their screen', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(done('a1', 'task', [entry(PRODUCTION)], 4000));
  await repos.attempts.save(done('a2', 'task', [entry(COPRODUCTION, 8)], 3000));
  await repos.attempts.save(
    done('a3', 'section', [entry(PRODUCTION, 8), entry(COPRODUCTION, 8)], 2000),
  );
  await repos.attempts.save(
    done('a4', 'section', [entry(PRODUCTION, 8), entry(COPRODUCTION)], 1000),
  );
  window.location.hash = '#/writing';
  renderApp({ catalog, repos });
  const list = await screen.findByRole('list', { name: 'Latest results' });
  const links = await within(list).findAllByRole('link');
  expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
    ['A new hobby · pending grading', '#/writing/attempt/a1'],
    ['Getting to the city centre · 32/40', '#/writing/attempt/a2'],
    ['Section · 8 / 10', '#/writing/attempt/a3'],
    ['Section · pending grading', '#/writing/attempt/a4'],
  ]);
});

it('lets the learner continue or discard an attempt in progress', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save({
    ...done('p1', 'task', [entry(PRODUCTION)], 1000),
    status: 'in-progress',
  });
  window.location.hash = '#/writing';
  renderApp({ catalog, repos });
  expect(await screen.findByRole('link', { name: 'Continue' })).toHaveAttribute(
    'href',
    `#/writing/practice/${PRODUCTION}`,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect((await repos.attempts.get('p1'))?.status).toBe('in-progress');
  expect(screen.getByText("Discard your text? This can't be undone.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Keep writing' }));
  expect((await repos.attempts.get('p1'))?.status).toBe('in-progress');
  expect(screen.getByRole('link', { name: 'Continue' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, discard' }));
  expect(screen.queryByRole('link', { name: 'Continue' })).not.toBeInTheDocument();
  expect((await repos.attempts.get('p1'))?.status).toBe('abandoned');
});
