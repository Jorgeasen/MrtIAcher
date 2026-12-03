import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderRoute } from '../test/renderRoute';
import { PageHeader } from './PageHeader';

it('renders the hero header with one h1, the brand, the level and a Settings link', async () => {
  renderRoute({
    path: '/',
    routes: { '/': <PageHeader variant="hero" title="Good evening" subtitle="12 days left" /> },
  });
  const headings = screen.getAllByRole('heading', { level: 1 });
  expect(headings).toHaveLength(1);
  expect(headings[0]).toHaveTextContent('Good evening');
  expect(screen.getByText('12 days left')).toBeInTheDocument();
  expect(screen.getByText('MrtIAcher')).toBeInTheDocument();
  expect(await screen.findByText('B1')).toBeInTheDocument();
  expect(screen.getByText('Target level:', { exact: false })).toHaveClass('sr-only');
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
});

it('renders the compact header with one h1, a crumb, chips and a Settings link', () => {
  const { container } = renderRoute({
    path: '/',
    routes: {
      '/': (
        <PageHeader
          variant="compact"
          title="A day out"
          crumb="Reading · Part 1"
          chips={['Matching', '6 questions']}
          skill="reading"
        />
      ),
    },
  });
  const headings = screen.getAllByRole('heading', { level: 1 });
  expect(headings).toHaveLength(1);
  expect(headings[0]).toHaveTextContent('A day out');
  expect(screen.getByText('Reading · Part 1')).toHaveClass('text-skill-reading-accent');
  const chips = screen.getByRole('list');
  expect(
    within(chips)
      .getAllByRole('listitem')
      .map((li) => li.textContent),
  ).toEqual(['Matching', '6 questions']);
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  expect(container.querySelector('[data-part="strip"]')).toHaveClass('bg-skill-reading-accent');
});

it('uses a cobalt strip for vocabulary and mock exams, and none without a skill', () => {
  const vocabulary = renderRoute({
    path: '/',
    routes: { '/': <PageHeader variant="compact" title="Vocabulary" skill="vocabulary" /> },
  });
  expect(vocabulary.container.querySelector('[data-part="strip"]')).toHaveClass('bg-cobalt');
  vocabulary.unmount();
  const mock = renderRoute({
    path: '/',
    routes: { '/': <PageHeader variant="compact" title="Mock exam" skill="mock" /> },
  });
  expect(mock.container.querySelector('[data-part="strip"]')).toHaveClass('bg-cobalt');
  mock.unmount();
  const plain = renderRoute({
    path: '/',
    routes: { '/': <PageHeader variant="compact" title="Progress" /> },
  });
  expect(plain.container.querySelector('[data-part="strip"]')).toBeNull();
});

it('names the Settings link in Spanish', async () => {
  const { initI18n } = await import('../i18n');
  await initI18n('es');
  renderRoute({
    path: '/',
    routes: { '/': <PageHeader variant="compact" title="Progreso" /> },
  });
  expect(screen.getByRole('link', { name: 'Ajustes' })).toHaveAttribute('href', '/settings');
});

it('leaves out the Settings link on Settings itself', () => {
  renderRoute({
    path: '/settings',
    routes: { '/settings': <PageHeader variant="compact" title="Settings" /> },
  });
  expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
});
