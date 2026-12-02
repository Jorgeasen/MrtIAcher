import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { deckFixture } from '../../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../../test/fixtures/vocabulary/vocabulary';
import { renderRoute } from '../../test/renderRoute';
import { HomePage } from './HomePage';

it('shows how many vocabulary cards are due today, linking to Vocabulary', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ vocab: { activeTopics: { B1: ['work'] } } });
  renderRoute({
    path: '/',
    routes: { '/': <HomePage /> },
    repos,
    vocabulary: vocabularyOf(deckFixture()),
  });
  expect(await screen.findByRole('link', { name: '2 cards for today' })).toHaveAttribute(
    'href',
    '/vocabulary',
  );
});
