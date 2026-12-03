import { act, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { MockExam, MockStep } from '../../data/mockExams';
import { attempt } from '../../test/progressFixtures';
import { renderApp } from '../../test/renderApp';
import { newMockExam } from './mockHelpers';

const catalog = createContentCatalog({});

function step(activity: MockStep['activity'], attemptId?: string, absent?: true): MockStep {
  return { activity, ...(attemptId ? { attemptId } : {}), ...(absent ? { absent } : {}) };
}

async function setup(mock: Partial<MockExam>, attempts: Attempt[]) {
  const repos = createMemoryRepositories();
  await repos.mockExams.save({ ...newMockExam('B1', 1_000, 'm1'), ...mock });
  for (const a of attempts) await repos.attempts.save(a);
  window.location.hash = '#/mock/m1';
  renderApp({ catalog, repos });
  return repos;
}

const reading = attempt({ id: 'r1', activity: 'reading', sectionMark: 8 });
const listening = attempt({ id: 'l1', activity: 'listening', sectionMark: 4.5 });
const writing = attempt({ id: 'w1', activity: 'writing', tasks: [] });
const speaking = attempt({ id: 's1', activity: 'speaking', tasks: [] });
const allSteps = [
  step('reading', 'r1'),
  step('listening', 'l1'),
  step('writing', 'w1'),
  step('speaking', 's1'),
];
const done = { status: 'completed', current: 3, finishedAt: 5 } as const;

function row(name: string) {
  return screen.getByRole('row', { name: new RegExp(`^${name}`) });
}

it('shows the five activities with marks, pass marks, pending links and the outcome', async () => {
  await setup({ ...done, steps: allSteps }, [reading, listening, writing, speaking]);
  expect(await screen.findByRole('heading', { name: 'Result' })).toBeInTheDocument();
  expect(within(row('Reading')).getByText('8')).toBeInTheDocument();
  expect(within(row('Reading')).getByLabelText('Passed')).toHaveTextContent('✓');
  expect(within(row('Listening')).getByText('4.5')).toBeInTheDocument();
  expect(within(row('Listening')).getByLabelText('Failed')).toHaveTextContent('✗');
  expect(within(row('Writing')).getByRole('link', { name: 'Register marks' })).toHaveAttribute(
    'href',
    '#/writing/attempt/w1',
  );
  expect(within(row('Speaking')).getByRole('link', { name: 'Register marks' })).toHaveAttribute(
    'href',
    '#/speaking/attempt/s1',
  );
  expect(within(row('Mediation')).getByRole('link', { name: 'Register marks' })).toHaveAttribute(
    'href',
    '#/writing/attempt/w1',
  );
  // a failed activity decides the outcome even with marks pending
  expect(screen.getByText('Fail')).toBeInTheDocument();
});

it('shows a pending outcome while marks are missing and no activity failed', async () => {
  await setup({ ...done, steps: allSteps }, [
    reading,
    { ...listening, sectionMark: 7 },
    writing,
    speaking,
  ]);
  await screen.findByRole('heading', { name: 'Result' });
  expect(screen.getByText('Pending')).toBeInTheDocument();
  // a pending activity is neutral, not drawn like a failed one
  expect(within(row('Writing')).getByLabelText('Pending')).toHaveClass('text-slate-500');
  expect(within(row('Writing')).getByLabelText('Pending')).not.toHaveClass('text-red-700');
  expect(within(row('Reading')).getByLabelText('Passed')).toHaveClass('text-green-700');
});

it('shows an activity that was not taken, with a failing outcome', async () => {
  await setup(
    {
      ...done,
      steps: [
        step('reading', 'r1'),
        step('listening', 'l1'),
        step('writing', 'w1'),
        step('speaking', undefined, true),
      ],
    },
    [reading, listening, writing],
  );
  await screen.findByRole('heading', { name: 'Result' });
  expect(within(row('Speaking')).getByText('Not taken')).toBeInTheDocument();
  expect(within(row('Mediation')).getByText('Not taken')).toBeInTheDocument();
  expect(within(row('Speaking')).getByLabelText('Not taken')).toHaveClass('text-red-700');
  expect(screen.getByText('Fail')).toBeInTheDocument();
});

it('shows the written part while the oral part is pending, without a link for speaking', async () => {
  await setup(
    {
      status: 'oral-pending',
      current: 3,
      steps: [
        step('reading', 'r1'),
        step('listening', 'l1'),
        step('writing', 'w1'),
        step('speaking'),
      ],
    },
    [reading, { ...listening, sectionMark: 7 }, writing],
  );
  await screen.findByRole('heading', { name: 'Result' });
  expect(within(row('Speaking')).queryByRole('link')).not.toBeInTheDocument();
  expect(within(row('Speaking')).getByText('Pending')).toBeInTheDocument();
  expect(within(row('Writing')).getByRole('link', { name: 'Register marks' })).toBeInTheDocument();
});

it('updates when a mark is registered and the window gets focus again', async () => {
  const repos = await setup({ ...done, steps: allSteps }, [
    reading,
    { ...listening, sectionMark: 7 },
    writing,
    speaking,
  ]);
  await screen.findByRole('heading', { name: 'Result' });
  expect(within(row('Reading')).getByText('8')).toBeInTheDocument();
  await repos.attempts.save({ ...reading, sectionMark: 6 });
  act(() => {
    window.dispatchEvent(new Event('focus'));
  });
  expect(await within(row('Reading')).findByText('6')).toBeInTheDocument();
});
