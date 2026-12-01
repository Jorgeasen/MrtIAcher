import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { initI18n } from '../../i18n';
import { fixtureFiles } from '../../test/fixtures/content';
import { renderApp } from '../../test/renderApp';

const catalog = createContentCatalog(fixtureFiles);

it('lists only the task types that have content', async () => {
  window.location.hash = '#/reading';
  renderApp({ catalog });
  expect(await screen.findByRole('button', { name: 'Matching' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Gapped text' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Multiple choice' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Sentence completion' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Surprise me' })).toBeInTheDocument();
});

it('lists the listening types too', async () => {
  window.location.hash = '#/listening';
  renderApp({ catalog });
  expect(await screen.findByRole('button', { name: 'Sentence completion' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Gapped text' })).not.toBeInTheDocument();
});

it('says the content is on its way when the level has none', async () => {
  window.location.hash = '#/reading';
  const repos = createMemoryRepositories();
  await repos.settings.update({ targetLevel: 'B2' });
  renderApp({ catalog, repos });
  expect(await screen.findByText('B2 content is on its way')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Matching' })).not.toBeInTheDocument();
});

it('enables "Full section" when every slot has a task', async () => {
  window.location.hash = '#/reading';
  renderApp({ catalog });
  const link = await screen.findByRole('link', { name: /full section/i });
  expect(link).toHaveAttribute('href', '#/reading/section');
});

it('disables "Full section" with the reason when a slot has no task', async () => {
  window.location.hash = '#/reading';
  const partial = createContentCatalog(
    Object.fromEntries(
      Object.entries(fixtureFiles).filter(([p]) => !p.includes('multiple-choice')),
    ),
  );
  renderApp({ catalog: partial });
  const button = await screen.findByRole('button', { name: /full section/i });
  expect(button).toBeDisabled();
  expect(screen.getByText(/no tasks yet for task 3/i)).toBeInTheDocument();
});

it('offers to continue or discard an attempt in progress', async () => {
  window.location.hash = '#/reading';
  const repos = createMemoryRepositories();
  const attempt: Attempt = {
    id: 'a1',
    mode: 'task',
    level: 'B1',
    activity: 'reading',
    status: 'in-progress',
    startedAt: 1,
    tasks: [{ taskId: 'b1-reading-matching-0001', answers: { '1': 'A' }, plays: 0 }],
  };
  await repos.attempts.save(attempt);
  renderApp({ catalog, repos });
  expect(await screen.findByRole('link', { name: 'Continue' })).toHaveAttribute(
    'href',
    '#/reading/practice/b1-reading-matching-0001',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(screen.queryByRole('link', { name: 'Continue' })).not.toBeInTheDocument();
  expect(await repos.attempts.getInProgress('reading')).toBeUndefined();
  expect((await repos.attempts.get('a1'))?.status).toBe('abandoned');
});

const sectionAttempt = (over: Partial<Attempt> = {}): Attempt => ({
  id: 's1',
  mode: 'section',
  level: 'B1',
  activity: 'reading',
  status: 'completed',
  startedAt: 1,
  finishedAt: 2,
  sectionMark: 6.94,
  tasks: [],
  ...over,
});

it('links a recent section result to its results page', async () => {
  window.location.hash = '#/reading';
  const repos = createMemoryRepositories();
  await repos.attempts.save(sectionAttempt());
  renderApp({ catalog, repos });
  const link = await screen.findByRole('link', { name: /^Section [0-9.]+$/ });
  expect(link).toHaveAttribute('href', '#/reading/section/results/s1');
  expect(link).toHaveTextContent('Section 6.9');
});

it('formats the recent section mark with the UI language', async () => {
  window.location.hash = '#/reading';
  const repos = createMemoryRepositories();
  await initI18n('es');
  await repos.attempts.save(sectionAttempt());
  renderApp({ catalog, repos });
  expect(await screen.findByRole('link', { name: /^Sección [0-9,]+$/ })).toHaveTextContent(
    'Sección 6,9',
  );
});

it('describes the blocked slots by task number and type, not by internal id', async () => {
  window.location.hash = '#/reading';
  const partial = createContentCatalog(
    Object.fromEntries(
      Object.entries(fixtureFiles).filter(([p]) => !p.includes('multiple-choice')),
    ),
  );
  renderApp({ catalog: partial });
  expect(
    await screen.findByText(/no tasks yet for task 3 \(Multiple choice\)/i),
  ).toBeInTheDocument();
  expect(screen.queryByText(/reading-3/)).not.toBeInTheDocument();
});

it('shows an error when discarding fails and keeps the attempt', async () => {
  window.location.hash = '#/reading';
  const repos = createMemoryRepositories();
  await repos.attempts.save({
    id: 'a1',
    mode: 'task',
    level: 'B1',
    activity: 'reading',
    status: 'in-progress',
    startedAt: 1,
    tasks: [{ taskId: 'b1-reading-matching-0001', answers: {}, plays: 0 }],
  });
  const failing = {
    ...repos,
    attempts: {
      ...repos.attempts,
      save: () => Promise.reject(new Error('disk full')),
    },
  };
  renderApp({ catalog, repos: failing });
  await userEvent.click(await screen.findByRole('button', { name: 'Discard' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/could not discard/i);
  expect(screen.getByRole('link', { name: 'Continue' })).toBeInTheDocument();
});
