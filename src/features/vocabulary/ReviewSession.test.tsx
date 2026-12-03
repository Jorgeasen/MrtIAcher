import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { createLazyVocabulary } from '../../content/vocabulary';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { newOwnWordId } from '../../data/vocab';
import { newFsrsState } from '../../domain/vocab/fsrs';
import type { CardKind, VocabCard } from '../../domain/vocab/types';
import { initI18n } from '../../i18n';
import { deckFixture } from '../../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../../test/fixtures/vocabulary/vocabulary';
import { renderRoute } from '../../test/renderRoute';
import { ReviewSession } from './ReviewSession';

const DAY = 86_400_000;

async function setup(topics: string[] = ['work'], prepare?: (r: Repositories) => Promise<void>) {
  const repos = createMemoryRepositories();
  await repos.settings.update({ vocab: { activeTopics: { B1: topics } } });
  if (prepare) await prepare(repos);
  renderRoute({
    path: '/vocabulary/review',
    routes: { '/vocabulary/review': <ReviewSession /> },
    repos,
    vocabulary: vocabularyOf(deckFixture()),
  });
  return repos;
}

/** An introduced card due yesterday. */
function dueCard(wordId: string, kind: CardKind, source: 'deck' | 'own' = 'deck'): VocabCard {
  const created = Date.now() - 30 * DAY;
  return {
    id: `${kind}-${wordId}`,
    wordId,
    kind,
    source,
    addedByUser: false,
    fsrs: {
      ...newFsrsState(created),
      state: 2,
      stability: 3,
      difficulty: 5,
      reps: 3,
      lastReview: Date.now() - 4 * DAY,
      due: Date.now() - DAY,
    },
    createdAt: created,
    introducedAt: created,
  };
}

it('recognise: word, category and example; then the meaning and four ratings', async () => {
  const user = userEvent.setup();
  const repos = await setup();
  expect(await screen.findByRole('heading', { level: 2, name: 'rely' })).toBeInTheDocument();
  expect(screen.getByText('1 / 2')).toBeInTheDocument();
  expect(screen.getByText('verb')).toBeInTheDocument();
  expect(screen.getByText('You can rely on me.')).toBeInTheDocument();
  expect(screen.queryByText('confiar, depender')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Show meaning' }));
  expect(screen.getByText('to depend on someone or something')).toBeInTheDocument();
  expect(screen.getByText('confiar, depender')).toBeInTheDocument();
  for (const name of ['Again', 'Hard', 'Good', 'Easy']) {
    expect(screen.getByRole('button', { name })).toBeInTheDocument();
  }
  await user.click(screen.getByRole('button', { name: 'Good' }));
  expect(await screen.findByRole('heading', { level: 2, name: 'company' })).toBeInTheDocument();
  // Rated Good, the new card is still learning: it comes back at the end of the queue.
  expect(screen.getByText('2 / 3')).toBeInTheDocument();
  expect((await repos.vocab.listLogs()).map((l) => l.rating)).toEqual([3]);
});

it('recognise in Spanish', async () => {
  await initI18n('es');
  const user = userEvent.setup();
  await setup();
  await user.click(await screen.findByRole('button', { name: 'Mostrar significado' }));
  for (const name of ['Otra vez', 'Difícil', 'Bien', 'Fácil']) {
    expect(screen.getByRole('button', { name })).toBeInTheDocument();
  }
});

it('produce: definition and gapped sentence; a right answer offers Good or Easy', async () => {
  const user = userEvent.setup();
  const repos = await setup(['work'], (r) =>
    r.vocab.saveCard(dueCard('b1-word-rely-verb', 'produce')),
  );
  expect(await screen.findByText('to depend on someone or something')).toBeInTheDocument();
  expect(screen.getByText('You can ___ on me.')).toBeInTheDocument();
  expect(screen.queryByText('rely')).not.toBeInTheDocument();
  await user.type(screen.getByLabelText('Type the missing word'), ' Rely ');
  await user.click(screen.getByRole('button', { name: 'Check' }));
  expect(screen.getByText('Correct!')).toBeInTheDocument();
  expect(screen.getByText('You can rely on me.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Again' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Good' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Easy' }));
  expect(await screen.findByRole('heading', { level: 2, name: 'company' })).toBeInTheDocument();
  expect((await repos.vocab.listLogs()).map((l) => [l.kind, l.rating])).toEqual([['produce', 4]]);
});

it('produce: a wrong answer shows the right one; "It was a typo" rates Hard', async () => {
  const user = userEvent.setup();
  const repos = await setup(['work'], (r) =>
    r.vocab.saveCard(dueCard('b1-word-rely-verb', 'produce')),
  );
  await user.type(await screen.findByLabelText('Type the missing word'), 'relay');
  await user.click(screen.getByRole('button', { name: 'Check' }));
  expect(screen.getByText('Not quite. The answer is: rely')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Again' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Good' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'It was a typo' }));
  await screen.findByRole('heading', { level: 2, name: 'company' });
  expect((await repos.vocab.listLogs()).map((l) => l.rating)).toEqual([2]);
});

it('produce: a wrong answer can be rated Again', async () => {
  const user = userEvent.setup();
  const repos = await setup(['work'], (r) =>
    r.vocab.saveCard(dueCard('b1-word-rely-verb', 'produce')),
  );
  await user.click(await screen.findByRole('button', { name: 'Check' }));
  // Nothing typed: there is no typo to forgive.
  expect(screen.queryByRole('button', { name: 'It was a typo' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Again' }));
  await screen.findByRole('heading', { level: 2, name: 'company' });
  expect((await repos.vocab.listLogs()).map((l) => l.rating)).toEqual([1]);
});

it('produce in Spanish offers "Ha sido una errata"', async () => {
  await initI18n('es');
  const user = userEvent.setup();
  await setup(['work'], (r) => r.vocab.saveCard(dueCard('b1-word-rely-verb', 'produce')));
  await user.type(await screen.findByLabelText('Escribe la palabra que falta'), 'x');
  await user.click(screen.getByRole('button', { name: 'Comprobar' }));
  expect(screen.getByRole('button', { name: 'Ha sido una errata' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Otra vez' })).toBeInTheDocument();
});

it('produce for an own word without definition shows the Spanish translation', async () => {
  const id = newOwnWordId();
  await setup([], async (r) => {
    await r.vocab.saveOwnWord({
      id,
      level: 'B1',
      word: 'rely',
      translation: 'depender',
      example: 'She ___ on her friends.',
      answer: 'relied',
      createdFrom: { activity: 'reading', taskId: 'b1-reading-matching-0001' },
      createdAt: 1,
    });
    await r.vocab.saveCard(dueCard(id, 'produce', 'own'));
  });
  expect(await screen.findByText('depender')).toBeInTheDocument();
  expect(screen.getByText('She ___ on her friends.')).toBeInTheDocument();
});

it('ends with a summary', async () => {
  const user = userEvent.setup();
  await setup();
  await user.click(await screen.findByRole('button', { name: 'Show meaning' }));
  await user.click(screen.getByRole('button', { name: 'Again' }));
  await user.click(await screen.findByRole('button', { name: 'Show meaning' }));
  await user.click(screen.getByRole('button', { name: 'Easy' }));
  // "rely" (rated Again) comes back once more at the end.
  expect(await screen.findByRole('heading', { level: 2, name: 'rely' })).toBeInTheDocument();
  expect(screen.getByText('3 / 3')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Show meaning' }));
  await user.click(screen.getByRole('button', { name: 'Easy' }));
  expect(await screen.findByRole('heading', { name: 'Session complete' })).toBeInTheDocument();
  expect(screen.getByText('You reviewed 2 cards.')).toBeInTheDocument();
  expect(screen.getByText('3 answers in all.')).toBeInTheDocument();
  expect(screen.getByText('Again: 1')).toBeInTheDocument();
  expect(screen.getByText('Easy: 2')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to Vocabulary' })).toHaveAttribute(
    'href',
    '/vocabulary',
  );
});

it('says when there is nothing to review', async () => {
  await setup([]);
  expect(await screen.findByText('Nothing to review today.')).toBeInTheDocument();
});

it('a failed save shows a warning and keeps the card', async () => {
  const user = userEvent.setup();
  const repos = await setup();
  repos.vocab.review = () => Promise.reject(new Error('quota'));
  await user.click(await screen.findByRole('button', { name: 'Show meaning' }));
  await user.click(screen.getByRole('button', { name: 'Good' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Your answer could not be saved. Try again.',
  );
  expect(screen.getByRole('heading', { level: 2, name: 'rely' })).toBeInTheDocument();
});

it('says when the vocabulary cannot be read', async () => {
  await setup(['work'], (r) => {
    r.vocab.listCards = () => Promise.reject(new Error('blocked'));
    return Promise.resolve();
  });
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Your vocabulary could not be read. Reload the page to try again.',
  );
  expect(screen.queryByText('Nothing to review today.')).not.toBeInTheDocument();
});

it('moves focus to the meaning after "Show meaning" and to the next card after a rating', async () => {
  const user = userEvent.setup();
  await setup();
  expect(await screen.findByRole('heading', { level: 2, name: 'rely' })).not.toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Show meaning' }));
  expect(screen.getByText('confiar, depender').closest('[tabindex="-1"]')).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Good' }));
  expect(await screen.findByRole('heading', { level: 2, name: 'company' })).toHaveFocus();
});

it('produce: announces the result politely, moves focus to it, and focuses the next card', async () => {
  const user = userEvent.setup();
  await setup(['work'], async (r) => {
    await r.vocab.saveCard(dueCard('b1-word-rely-verb', 'produce'));
  });
  await user.type(await screen.findByLabelText('Type the missing word'), 'relay');
  await user.click(screen.getByRole('button', { name: 'Check' }));
  const result = screen.getByRole('status');
  expect(result).toHaveTextContent('Not quite. The answer is: rely');
  expect(result).toHaveAttribute('aria-live', 'polite');
  expect(result).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Again' }));
  expect(await screen.findByRole('heading', { level: 2, name: 'company' })).toHaveFocus();
});

it('produce: a right answer is announced too', async () => {
  const user = userEvent.setup();
  await setup(['work'], async (r) => {
    await r.vocab.saveCard(dueCard('b1-word-rely-verb', 'produce'));
  });
  await user.type(await screen.findByLabelText('Type the missing word'), 'rely');
  await user.click(screen.getByRole('button', { name: 'Check' }));
  expect(screen.getByRole('status')).toHaveTextContent('Correct!');
  expect(screen.getByRole('status')).toHaveFocus();
});

it('vocabulary session waits for decks', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ vocab: { activeTopics: { B1: ['work'] } } });
  const deck = deckFixture();
  let release: () => void = () => undefined;
  let fail: () => void = () => undefined;
  let calls = 0;
  const vocabulary = createLazyVocabulary({
    index: vocabularyOf(deck).listDecks('B1'),
    loaders: {
      [`/content/b1/vocabulary/${deck.id}.json`]: () =>
        new Promise((resolve, reject) => {
          calls += 1;
          release = () => resolve(deck);
          fail = () => reject(new Error('Failed to fetch'));
        }),
    },
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  renderRoute({
    path: '/vocabulary/review',
    routes: { '/vocabulary/review': <ReviewSession /> },
    repos,
    vocabulary,
  });
  expect(await screen.findByText('Loading…')).toBeInTheDocument();
  await vi.waitFor(() => expect(calls).toBe(1));
  act(() => fail());
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Loading…')).toBeInTheDocument();
  await vi.waitFor(() => expect(calls).toBe(2));
  expect(screen.queryByRole('heading', { level: 2, name: 'rely' })).not.toBeInTheDocument();
  act(() => release());
  expect(await screen.findByRole('heading', { level: 2, name: 'rely' })).toBeInTheDocument();
});
