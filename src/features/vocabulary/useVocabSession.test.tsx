import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it } from 'vitest';
import { SettingsProvider } from '../../app/settings/SettingsProvider';
import { VocabularyProvider } from '../../content/VocabularyProvider';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { newOwnWordId, type OwnWord } from '../../data/vocab';
import { newFsrsState } from '../../domain/vocab/fsrs';
import type { VocabCard } from '../../domain/vocab/types';
import { deckFixture } from '../../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../../test/fixtures/vocabulary/vocabulary';
import { useVocabSession } from './useVocabSession';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 2, 10, 0, 0).getTime();
const now = () => NOW;

async function setup(prepare?: (repos: Repositories) => Promise<void>) {
  const repos = createMemoryRepositories();
  await repos.settings.update({ vocab: { activeTopics: { B1: ['work'] } } });
  if (prepare) await prepare(repos);
  const vocabulary = vocabularyOf(deckFixture());
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>
      <VocabularyProvider vocabulary={vocabulary}>
        <SettingsProvider>{children}</SettingsProvider>
      </VocabularyProvider>
    </RepositoryProvider>
  );
  const view = renderHook(() => useVocabSession({ now }), { wrapper });
  await waitFor(() => expect(view.result.current.status).toBe('ready'));
  return { repos, ...view };
}

/** A recognise card already in review, due yesterday, with the given stability. */
function reviewedCard(wordId: string, stability: number): VocabCard {
  return {
    id: `card-${wordId}`,
    wordId,
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    fsrs: {
      ...newFsrsState(NOW - 40 * DAY),
      state: 2,
      stability,
      difficulty: 5,
      reps: 4,
      scheduledDays: 20,
      lastReview: NOW - 21 * DAY,
      due: NOW - DAY,
    },
    createdAt: NOW - 40 * DAY,
    introducedAt: NOW - 40 * DAY,
  };
}

it('builds the session from the active topics once the settings are loaded', async () => {
  const { result, repos } = await setup();
  expect(result.current.items.map((i) => [i.word.word, i.card.kind])).toEqual([
    ['rely', 'recognise'],
    ['company', 'recognise'],
  ]);
  expect(result.current.current?.word.answers).toEqual(['rely']);
  // New cards are created on the fly: nothing is stored before the first rating.
  expect(await repos.vocab.listCards()).toEqual([]);
});

it('rating a new card stores it introduced now, logs the rating and moves on', async () => {
  const { result, repos } = await setup();
  await act(() => result.current.rate(3));
  const [card] = await repos.vocab.listCards();
  expect(card).toMatchObject({
    wordId: 'b1-word-rely-verb',
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    introducedAt: NOW,
  });
  const [log] = await repos.vocab.listLogs();
  expect(log).toMatchObject({ cardId: card?.id, rating: 3, reviewedAt: NOW });
  expect(result.current.index).toBe(1);
  expect(result.current.current?.word.word).toBe('company');
  expect(await repos.vocab.countIntroducedSince(NOW - 1)).toBe(1);
});

it('puts due cards first and ends with the ratings given', async () => {
  const { result } = await setup((repos) =>
    repos.vocab.saveCard(reviewedCard('b1-word-company-noun', 3)),
  );
  expect(result.current.items.map((i) => i.word.word)).toEqual(['company', 'rely']);
  await act(() => result.current.rate(1)); // company lapses: relearning, back at the end
  await act(() => result.current.rate(4)); // rely: easy, straight to review
  expect(result.current.done).toBe(false);
  expect(result.current.current?.word.word).toBe('company');
  await act(() => result.current.rate(4));
  expect(result.current.done).toBe(true);
  expect(result.current.ratings).toEqual([1, 4, 4]);
  expect(result.current.reviewedCards).toBe(2);
});

it('a recognise card that becomes stable for a week creates its produce card for later sessions', async () => {
  const { result, repos, unmount } = await setup((repos) =>
    repos.vocab.saveCard(reviewedCard('b1-word-rely-verb', 20)),
  );
  expect(result.current.current?.card.kind).toBe('recognise');
  await act(() => result.current.rate(3));
  const produce = (await repos.vocab.listCards()).find((c) => c.kind === 'produce');
  expect(produce).toMatchObject({
    wordId: 'b1-word-rely-verb',
    source: 'deck',
    addedByUser: false,
    createdAt: NOW,
  });
  expect(produce?.introducedAt).toBeUndefined();
  // Not added to the running session.
  expect(result.current.items.some((i) => i.card.kind === 'produce')).toBe(false);
  unmount();

  const later = await setup(async (next) => {
    for (const card of await repos.vocab.listCards()) await next.vocab.saveCard(card);
  });
  const item = later.result.current.items.find((i) => i.card.kind === 'produce');
  expect(item?.card.id).toBe(produce?.id);
});

it('takes own words with their answers and translation', async () => {
  const word: OwnWord = {
    id: newOwnWordId(),
    level: 'B1',
    word: 'rely',
    translation: 'depender',
    example: 'She ___ on her friends.',
    answer: 'relied',
    createdFrom: { activity: 'reading', taskId: 'b1-reading-matching-0001' },
    createdAt: NOW - DAY,
  };
  const { result } = await setup(async (repos) => {
    await repos.vocab.saveOwnWord(word);
    await repos.vocab.saveCard({
      id: 'own-card',
      wordId: word.id,
      kind: 'recognise',
      source: 'own',
      addedByUser: true,
      fsrs: newFsrsState(NOW - DAY),
      createdAt: NOW - DAY,
    });
  });
  const first = result.current.items[0];
  expect(first?.card.id).toBe('own-card');
  expect(first?.word).toMatchObject({
    word: 'rely',
    translation: 'depender',
    answers: ['relied', 'rely'],
  });
});

it('a failed save shows a warning and does not move on', async () => {
  const { result, repos } = await setup();
  repos.vocab.review = () => Promise.reject(new Error('quota'));
  await act(() => result.current.rate(3));
  expect(result.current.saveError).toBe(true);
  expect(result.current.index).toBe(0);
  expect(await repos.vocab.listCards()).toEqual([]);
});

it('a new card rated Good comes back once at the end of the queue, then graduates', async () => {
  const { result } = await setup();
  await act(() => result.current.rate(3)); // rely: learning
  await act(() => result.current.rate(3)); // company: learning
  expect(result.current.items.map((i) => i.word.word)).toEqual([
    'rely',
    'company',
    'rely',
    'company',
  ]);
  const again = result.current.current;
  expect(again?.word.word).toBe('rely');
  expect(again?.card.introducedAt).toBe(NOW);
  await act(() => result.current.rate(3)); // rely: review
  await act(() => result.current.rate(3)); // company: review
  expect(result.current.items).toHaveLength(4);
  expect(result.current.done).toBe(true);
  expect(result.current.reviewedCards).toBe(2);
  expect(result.current.ratings).toHaveLength(4);
});

it('a card shows at most twice more in a session; after that it waits for the next one', async () => {
  const { result, repos } = await setup();
  await act(() => result.current.rate(1)); // rely
  await act(() => result.current.rate(4)); // company: review
  await act(() => result.current.rate(1)); // rely, 1st extra showing
  await act(() => result.current.rate(1)); // rely, 2nd extra showing: no more
  expect(result.current.items.map((i) => i.word.word)).toEqual(['rely', 'company', 'rely', 'rely']);
  expect(result.current.done).toBe(true);
  expect(result.current.ratings).toEqual([1, 4, 1, 1]);
  expect(result.current.reviewedCards).toBe(2);
  const logs = await repos.vocab.listLogs();
  expect(logs).toHaveLength(4);
  // Every showing of "rely" updated the same stored card.
  const relyCards = logs.filter((l) => l.wordId === 'b1-word-rely-verb').map((l) => l.cardId);
  expect(new Set(relyCards).size).toBe(1);
});

it('ignores a second rating while the first is being saved', async () => {
  const { result, repos } = await setup();
  await act(async () => {
    await Promise.all([result.current.rate(4), result.current.rate(4)]);
  });
  expect(await repos.vocab.listLogs()).toHaveLength(1);
  expect(result.current.index).toBe(1);
});

it('reports a read failure instead of an empty session', async () => {
  const repos = createMemoryRepositories();
  repos.vocab.listCards = () => Promise.reject(new Error('blocked'));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>
      <VocabularyProvider vocabulary={vocabularyOf(deckFixture())}>
        <SettingsProvider>{children}</SettingsProvider>
      </VocabularyProvider>
    </RepositoryProvider>
  );
  const { result } = renderHook(() => useVocabSession({ now }), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('error'));
});
