import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { createLazyVocabulary } from '../../content/vocabulary';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { estimatedResult } from '../../domain/progress/estimate';
import { markHistory } from '../../domain/progress/history';
import { newFsrsState } from '../../domain/vocab/fsrs';
import type { VocabCard } from '../../domain/vocab/types';
import { initI18n } from '../../i18n';
import { deckFixture } from '../../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../../test/fixtures/vocabulary/vocabulary';
import { attempt, CTX, gradedTask, pendingTask } from '../../test/progressFixtures';
import { renderApp } from '../../test/renderApp';
import { newMockExam } from '../mock/mockHelpers';
import { EstimateCard } from './EstimateCard';
import type { ProgressView } from './useProgress';

const DAY = 86_400_000;

async function show(attempts: Attempt[], cards: VocabCard[] = []) {
  const repos = createMemoryRepositories();
  for (const a of attempts) await repos.attempts.save(a);
  for (const c of cards) await repos.vocab.saveCard(c);
  window.location.hash = '#/progress';
  renderApp({ repos, vocabulary: vocabularyOf(deckFixture()) });
  return repos;
}

function card(id: string, wordId: string, state: 0 | 1 | 2 | 3): VocabCard {
  return {
    id,
    wordId,
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    fsrs: { ...newFsrsState(0), state },
    createdAt: 0,
    introducedAt: 0,
  };
}

function row(name: string) {
  return screen.getByRole('row', { name: new RegExp(`^${name}`) });
}

it('empty states with no attempts, vocabulary or mock exams', async () => {
  await show([]);
  expect(await screen.findByRole('heading', { level: 1, name: 'Progress' })).toBeInTheDocument();
  expect(await screen.findByText(/Do a section or a mock exam/)).toBeInTheDocument();
  expect(screen.getByText('No marks in the last weeks yet.')).toBeInTheDocument();
  expect(screen.getByText(/No streak yet/)).toBeInTheDocument();
  expect(screen.getByText('You have not started learning words yet.')).toBeInTheDocument();
  expect(await screen.findByText('No mock exams yet.')).toBeInTheDocument();
});

it('shows the estimate, the activity holding back and the distances to 5 and 6.5', async () => {
  const now = Date.now();
  await show([
    attempt({ id: 'r1', activity: 'reading', sectionMark: 8, finishedAt: now }),
    attempt({ id: 'l1', activity: 'listening', sectionMark: 4.5, finishedAt: now }),
    attempt({ id: 'w1', activity: 'writing', tasks: [], finishedAt: now }),
  ]);
  expect(await screen.findByText("Today you'd be: Fail")).toBeInTheDocument();
  expect(screen.getByText('Holding you back: Listening')).toBeInTheDocument();
  const listening = row('Listening');
  expect(within(listening).getByText('4.5')).toBeInTheDocument();
  expect(within(listening).getByText('+0.5')).toBeInTheDocument();
  expect(within(listening).getByText('+2')).toBeInTheDocument();
  expect(within(row('Reading')).getAllByRole('img', { name: 'Reached' })).toHaveLength(2);
  // a pending mark says so once; the distances show a dash (keeps the table narrow)
  expect(within(row('Writing')).getAllByText('Pending')).toHaveLength(1);
  expect(within(row('Writing')).getAllByText('–')).toHaveLength(2);
  // never practised at this level: said as such, not as pending
  expect(within(row('Speaking')).getByText('Not practised yet')).toBeInTheDocument();
  expect(within(row('Speaking')).queryByText('Pending')).not.toBeInTheDocument();
});

it('names the activity not practised yet when nothing fails', async () => {
  const now = Date.now();
  await show([
    attempt({ id: 'r1', activity: 'reading', sectionMark: 8, finishedAt: now }),
    attempt({ id: 'w1', activity: 'writing', tasks: [], finishedAt: now }),
  ]);
  expect(await screen.findByText('Not practised yet: Listening')).toBeInTheDocument();
  expect(screen.queryByText(/Waiting for marks/)).not.toBeInTheDocument();
  expect(within(row('Writing')).getByText('Pending')).toBeInTheDocument();
});

it('names the activity waiting for its marks', async () => {
  const now = Date.now();
  await show([
    attempt({ id: 'r1', activity: 'reading', sectionMark: 8, finishedAt: now }),
    attempt({ id: 'l1', activity: 'listening', sectionMark: 8, finishedAt: now }),
    attempt({ id: 'w1', activity: 'writing', tasks: [], finishedAt: now }),
  ]);
  expect(await screen.findByText('Waiting for marks: Writing')).toBeInTheDocument();
});

it('draws one SVG line per activity with an accessible title, legend and data table', async () => {
  const now = Date.now();
  await show([
    attempt({ id: 'r1', activity: 'reading', sectionMark: 6, finishedAt: now - 3 * DAY }),
    attempt({ id: 'r2', activity: 'reading', sectionMark: 8, finishedAt: now - DAY }),
    attempt({ id: 'l1', activity: 'listening', sectionMark: 5, finishedAt: now - 2 * DAY }),
    attempt({ id: 'l2', activity: 'listening', sectionMark: 7, finishedAt: now }),
  ]);
  const chart = await screen.findByRole('img', { name: 'Marks in the last 8 weeks' });
  expect(chart.tagName.toLowerCase()).toBe('svg');
  expect(chart.querySelectorAll('[data-activity="reading"] polyline')).toHaveLength(1);
  expect(chart.querySelectorAll('[data-activity="listening"] polyline')).toHaveLength(1);
  expect(chart.querySelectorAll('[data-activity="writing"] polyline')).toHaveLength(0);
  const legend = screen.getByRole('list', { name: 'Legend' });
  expect(within(legend).getAllByRole('listitem')).toHaveLength(5);
  const details = screen.getByText('Show the data as a table').closest('details');
  expect(details).not.toBeNull();
  const table = within(details as HTMLElement).getByRole('table', { hidden: true });
  expect(within(table).getAllByRole('row', { hidden: true })).toHaveLength(5); // header + 4 points
});

it('shows the streak and a 28-day calendar with the practised days', async () => {
  const now = Date.now();
  await show([
    attempt({ id: 'r1', activity: 'reading', sectionMark: 6, finishedAt: now }),
    attempt({ id: 'r2', activity: 'reading', sectionMark: 6, finishedAt: now - DAY }),
  ]);
  expect(await screen.findByText('2 days in a row')).toBeInTheDocument();
  const calendar = screen.getByRole('list', { name: 'Last 4 weeks' });
  const items = within(calendar).getAllByRole('listitem');
  expect(items).toHaveLength(28);
  const practised = items.filter((i) => /: practised$/.test(i.getAttribute('aria-label') ?? ''));
  expect(practised).toHaveLength(2);
});

it('vocabulary: cards for today, learned and learning', async () => {
  await show(
    [],
    [
      card('c1', 'b1-word-rely-verb', 2),
      card('c2', 'b1-word-company-noun', 1),
      card('c3', 'b2-word-other-verb', 2),
    ],
  );
  expect(await screen.findByText('1 word learned')).toBeInTheDocument();
  expect(screen.getByText('1 word in learning')).toBeInTheDocument();
  expect(screen.getByText(/cards? for today/)).toBeInTheDocument();
});

it('shows the estimate in Spanish with decimal comma', async () => {
  await initI18n('es');
  await show([
    attempt({ id: 'r1', activity: 'reading', sectionMark: 7.5, finishedAt: Date.now() }),
  ]);
  expect(await screen.findByText('Hoy serías: Pendiente')).toBeInTheDocument();
  expect(within(row('Lectura')).getByText('7,5')).toBeInTheDocument();
});

it('flags a section with newer marks pending', () => {
  const attempts = [
    attempt({
      id: 'w1',
      activity: 'writing',
      finishedAt: 10,
      tasks: [gradedTask('w1', 8), gradedTask('w2', 8)],
    }),
    attempt({ id: 'w2', activity: 'writing', finishedAt: 20, tasks: [pendingTask('w1')] }),
  ];
  const view: Extract<ProgressView, { phase: 'ready' }> = {
    phase: 'ready',
    level: 'B1',
    now: 30,
    ctx: CTX,
    attemptCount: 2,
    estimate: estimatedResult(attempts, 'B1', CTX),
    history: markHistory(attempts, 'B1', CTX),
    days: new Set(),
    streak: 0,
    vocab: { status: 'ready', started: false, dueCount: 0, learned: 0, learning: 0 },
  };
  render(<EstimateCard view={view} />);
  expect(
    within(row('Writing')).getByText('There is a newer section waiting for its marks'),
  ).toBeInTheDocument();
});

it('lists only the mock exams of the target level, each showing its level', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ targetLevel: 'B2' });
  await repos.mockExams.save({ ...newMockExam('B1', Date.UTC(2026, 10, 20, 12), 'b1') });
  await repos.mockExams.save({
    ...newMockExam('B2', Date.UTC(2026, 10, 21, 12), 'b2'),
    status: 'abandoned',
  });
  window.location.hash = '#/progress';
  renderApp({ repos, vocabulary: vocabularyOf(deckFixture()) });
  const list = await screen.findByRole('list', { name: 'Recent mock exams' });
  const items = within(list).getAllByRole('listitem');
  expect(items).toHaveLength(1);
  expect(items[0]).toHaveTextContent('B2');
  expect(within(items[0] as HTMLElement).getByRole('link')).toHaveAttribute('href', '#/mock/b2');
});

it('a deck load failure keeps the marks visible and offers a retry in the vocabulary summary', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const deck = deckFixture();
  let calls = 0;
  const vocabulary = createLazyVocabulary({
    index: vocabularyOf(deck).listDecks('B1'),
    loaders: {
      [`/content/b1/vocabulary/${deck.id}.json`]: () => {
        calls += 1;
        return calls === 1 ? Promise.reject(new Error('Failed to fetch')) : Promise.resolve(deck);
      },
    },
  });
  const repos = createMemoryRepositories();
  await repos.attempts.save(
    attempt({ id: 'r1', activity: 'reading', sectionMark: 8, finishedAt: Date.now() }),
  );
  await repos.vocab.saveCard(card('c1', 'b1-word-rely-verb', 2));
  window.location.hash = '#/progress';
  renderApp({ repos, vocabulary });
  const summary = (await screen.findByRole('heading', { name: 'Vocabulary' })).closest('section');
  if (!summary) throw new Error('no vocabulary section');
  expect(await within(summary).findByRole('alert')).toBeInTheDocument();
  expect(within(row('Reading')).getByText('8')).toBeInTheDocument();
  await userEvent.click(within(summary).getByRole('button', { name: 'Retry' }));
  expect(await within(summary).findByText('1 word learned')).toBeInTheDocument();
  expect(calls).toBe(2);
});

it('in Spanish, a skill waiting for its marks says «Pendiente de nota», as on Home', async () => {
  await initI18n('es');
  const now = Date.now();
  await show([
    attempt({ id: 'r1', activity: 'reading', sectionMark: 8, finishedAt: now }),
    attempt({ id: 'l1', activity: 'listening', sectionMark: 8, finishedAt: now }),
    attempt({ id: 'w1', activity: 'writing', tasks: [], finishedAt: now }),
  ]);
  expect(await screen.findByText('Pendiente de nota: Escritura')).toBeInTheDocument();
});
