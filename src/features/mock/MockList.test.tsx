import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { attempt } from '../../test/progressFixtures';
import { renderApp } from '../../test/renderApp';
import { newMockExam } from './mockHelpers';

const catalog = createContentCatalog({});
const DAY = 86_400_000;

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
