import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { deckFixture } from '../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../test/fixtures/vocabulary/vocabulary';
import { renderApp } from '../test/renderApp';

it('opens Home with its greeting', () => {
  renderApp();
  expect(
    screen.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)$/ }),
  ).toBeInTheDocument();
});

it('opens a writing attempt at /writing/attempt/:attemptId', async () => {
  window.location.hash = '#/writing/attempt/unknown';
  renderApp();
  expect(await screen.findByText('This attempt was not found.')).toBeInTheDocument();
});

it('opens Vocabulary at /vocabulary and the review at /vocabulary/review', async () => {
  window.location.hash = '#/vocabulary';
  const { unmount } = renderApp({ vocabulary: vocabularyOf(deckFixture()) });
  expect(
    await screen.findByRole('heading', { name: 'Choose the topics you want to learn' }),
  ).toBeInTheDocument();
  unmount();
  window.location.hash = '#/vocabulary/review';
  renderApp({ vocabulary: vocabularyOf(deckFixture()) });
  expect(
    await screen.findByRole('heading', { level: 1, name: "Today's review" }),
  ).toBeInTheDocument();
});
