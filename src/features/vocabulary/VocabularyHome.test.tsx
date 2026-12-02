import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { newOwnWordId, type OwnWord } from '../../data/vocab';
import { newFsrsState } from '../../domain/vocab/fsrs';
import { initI18n } from '../../i18n';
import { deckFixture, travelDeckFixture } from '../../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../../test/fixtures/vocabulary/vocabulary';
import { renderRoute } from '../../test/renderRoute';
import { VocabularyHome } from './VocabularyHome';

const vocabulary = vocabularyOf(deckFixture(), travelDeckFixture());

function show(repos: Repositories = createMemoryRepositories()) {
  return renderRoute({
    path: '/vocabulary',
    routes: { '/vocabulary': <VocabularyHome /> },
    repos,
    vocabulary,
  });
}

async function withTopics(topics: string[]): Promise<Repositories> {
  const repos = createMemoryRepositories();
  await repos.settings.update({ vocab: { activeTopics: { B1: topics } } });
  return repos;
}

function ownWord(overrides: Partial<OwnWord> = {}): OwnWord {
  return {
    id: newOwnWordId(),
    level: 'B1',
    word: 'cosy',
    translation: 'acogedor',
    createdFrom: { activity: 'reading', taskId: 'b1-reading-matching-0001' },
    createdAt: 1,
    ...overrides,
  };
}

it('first visit: asks for the topics and saves them in the settings', async () => {
  const user = userEvent.setup();
  const { repos } = show();
  expect(
    await screen.findByRole('heading', { name: 'Choose the topics you want to learn' }),
  ).toBeInTheDocument();
  const start = screen.getByRole('button', { name: 'Start learning' });
  expect(start).toBeDisabled();
  await user.click(screen.getByRole('checkbox', { name: /Travel and holidays/ }));
  await user.click(start);
  expect(await screen.findByText('1 card for today')).toBeInTheDocument();
  expect((await repos.settings.get()).vocab.activeTopics.B1).toEqual(['travel']);
});

it('shows the picker in Spanish', async () => {
  await initI18n('es');
  show();
  expect(
    await screen.findByRole('heading', { name: 'Elige los temas que quieres aprender' }),
  ).toBeInTheDocument();
});

it('with topics: count for today, review button and topics with switch and progress', async () => {
  const user = userEvent.setup();
  const repos = await withTopics(['work']);
  // "rely" learned (in review), so 1 new card ("company") is left for today.
  await repos.vocab.saveCard({
    id: 'c1',
    wordId: 'b1-word-rely-verb',
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    fsrs: { ...newFsrsState(0), state: 2, stability: 3, due: Date.now() + 5 * 86_400_000 },
    createdAt: 0,
    introducedAt: 0,
  });
  show(repos);
  expect(await screen.findByText('1 card for today')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Review today' })).toHaveAttribute(
    'href',
    '/vocabulary/review',
  );
  const work = screen.getByRole('checkbox', { name: /Work and jobs/ });
  expect(work).toBeChecked();
  expect(screen.getByText('1/2 learned')).toBeInTheDocument();
  expect(screen.getByText('0/1 learned')).toBeInTheDocument();

  await user.click(screen.getByRole('checkbox', { name: /Travel and holidays/ }));
  expect(await screen.findByText('2 cards for today')).toBeInTheDocument();
  expect((await repos.settings.get()).vocab.activeTopics.B1).toEqual(['work', 'travel']);

  await user.click(work);
  await waitFor(async () =>
    expect((await repos.settings.get()).vocab.activeTopics.B1).toEqual(['travel']),
  );
});

it('with nothing to review: no review link', async () => {
  const repos = await withTopics([]);
  show(repos);
  expect(await screen.findByText('0 cards for today')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Review today' })).not.toBeInTheDocument();
});

it('lists own words; edits the translation and deletes after confirming', async () => {
  const user = userEvent.setup();
  const repos = await withTopics(['work']);
  const word = ownWord({ definition: 'warm and comfortable' });
  await repos.vocab.saveOwnWord(word);
  await repos.vocab.saveOwnWord(ownWord({ word: 'tiny', translation: 'diminuto', createdAt: 2 }));
  show(repos);

  const list = await screen.findByRole('list', { name: 'My words' });
  const item = within(list).getByText('cosy').closest('li');
  if (!item) throw new Error('no list item');
  expect(within(item).getByText('acogedor')).toBeInTheDocument();

  await user.click(within(item).getByRole('button', { name: 'Edit' }));
  const translation = within(item).getByLabelText('Spanish translation');
  await user.clear(translation);
  await user.click(within(item).getByRole('button', { name: 'Save' }));
  expect(within(item).getByRole('alert')).toHaveTextContent('Write the translation.');
  await user.type(translation, 'cálido');
  await user.click(within(item).getByRole('button', { name: 'Save' }));
  expect(await within(item).findByText('cálido')).toBeInTheDocument();
  expect((await repos.vocab.listOwnWords())[0]).toMatchObject({
    translation: 'cálido',
    definition: 'warm and comfortable',
  });

  await user.click(within(item).getByRole('button', { name: 'Delete' }));
  expect(within(item).getByText('Delete this word and its reviews?')).toBeInTheDocument();
  await user.click(within(item).getByRole('button', { name: 'Yes, delete' }));
  await waitFor(() => expect(screen.queryByText('cosy')).not.toBeInTheDocument());
  expect((await repos.vocab.listOwnWords()).map((w) => w.word)).toEqual(['tiny']);
});

it('says when there are no own words', async () => {
  show(await withTopics(['work']));
  expect(await screen.findByText(/You have not added any words yet/)).toBeInTheDocument();
});

it('says when the vocabulary cannot be read', async () => {
  const repos = await withTopics(['work']);
  repos.vocab.listOwnWords = () => Promise.reject(new Error('blocked'));
  show(repos);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Your vocabulary could not be read. Reload the page to try again.',
  );
  expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
});

it('does not offer the topic picker when the settings could not be read', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ vocab: { activeTopics: { B1: ['work'] } } });
  repos.settings.get = () => Promise.reject(new Error('blocked'));
  show(repos);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Your settings could not be read. Reload the page to try again.',
  );
  expect(
    screen.queryByRole('heading', { name: 'Choose the topics you want to learn' }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect((await repos.settings.update({})).vocab.activeTopics.B1).toEqual(['work']);
});
