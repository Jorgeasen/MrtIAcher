import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { attempt } from '../../test/progressFixtures';
import { renderApp } from '../../test/renderApp';
import { newMockExam } from './mockHelpers';

const catalog = createContentCatalog({});
const DAY = 86_400_000;

// The route is lazy: under a loaded full run, transforming its module graph for the first time
// can outlast the default 1000 ms of `findBy*`. Load it up front (beforeAll has its own timeout).
beforeAll(async () => {
  await import('./MockHome');
}, 30_000);

it('lists the recent mock exams with date, status and result, linking to each', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save({
    ...newMockExam('B1', Date.UTC(2026, 10, 20, 12), 'old'),
    status: 'completed',
    current: 3,
    steps: [
      { activity: 'reading', attemptId: 'r1' },
      { activity: 'listening', attemptId: 'l1' },
      { activity: 'writing' },
      { activity: 'speaking', absent: true },
    ],
  });
  await repos.attempts.save(attempt({ id: 'r1', activity: 'reading', sectionMark: 8 }));
  await repos.attempts.save(attempt({ id: 'l1', activity: 'listening', sectionMark: 8 }));
  await repos.mockExams.save({
    ...newMockExam('B1', Date.UTC(2026, 10, 25, 12), 'gone'),
    status: 'abandoned',
  });
  await repos.mockExams.save(newMockExam('B1', Date.UTC(2026, 10, 25, 12) + DAY, 'open'));

  window.location.hash = '#/mock';
  renderApp({ catalog, repos });
  const list = await screen.findByRole('list', { name: 'Recent mock exams' });
  const items = within(list).getAllByRole('listitem');
  expect(items).toHaveLength(3);
  expect(items[0]).toHaveTextContent('Written part');
  expect(items[1]).toHaveTextContent('Abandoned');
  expect(items[2]).toHaveTextContent('Finished');
  for (const item of items) expect(item).toHaveTextContent('B1');
  expect(await within(items[2] as HTMLElement).findByText('Fail')).toBeInTheDocument();
  expect(within(items[1] as HTMLElement).queryByText('Fail')).not.toBeInTheDocument();
  expect(within(items[0] as HTMLElement).getByRole('link')).toHaveAttribute('href', '#/mock/open');
  expect(within(items[2] as HTMLElement).getByRole('link')).toHaveAttribute('href', '#/mock/old');
});

it('says so when there are no mock exams', async () => {
  window.location.hash = '#/mock';
  renderApp({ catalog });
  expect(await screen.findByText('No mock exams yet.')).toBeInTheDocument();
});

it('refreshes the list on the mock exam home after abandoning the open mock exam', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save(newMockExam('B1', Date.UTC(2026, 10, 25, 12), 'open'));
  window.location.hash = '#/mock';
  renderApp({ catalog, repos });
  const list = await screen.findByRole('list', { name: 'Recent mock exams' });
  expect(within(list).getByRole('listitem')).toHaveTextContent('Written part');

  await userEvent.click(screen.getByRole('button', { name: 'Abandon the mock exam' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, abandon' }));

  const row = await screen.findByText('Abandoned');
  expect(row.closest('li')).toHaveTextContent('Abandoned');
  expect(screen.queryByText('Written part', { selector: 'li span' })).not.toBeInTheDocument();
});
