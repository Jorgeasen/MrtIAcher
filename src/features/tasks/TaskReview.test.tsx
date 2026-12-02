import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { TaskContent } from '../../content/taskContent';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { newOwnWordId } from '../../data/vocab';
import type { TaskScore } from '../../domain/taskScoring';
import { newFsrsState } from '../../domain/vocab/fsrs';
import { initI18n } from '../../i18n';
import { fixtureFiles } from '../../test/fixtures/content';
import { deckFixture } from '../../test/fixtures/vocabulary/decks';
import { vocabularyOf } from '../../test/fixtures/vocabulary/vocabulary';
import { renderRoute } from '../../test/renderRoute';
import { TaskReview } from './TaskReview';

const catalog = createContentCatalog(fixtureFiles);
const vocabulary = vocabularyOf(deckFixture());

function fixture(id: string): TaskContent {
  const found = catalog.get(id);
  if (!found) throw new Error(`no task ${id}`);
  return structuredClone(found);
}

/** The multiple-choice reading fixture with a text that uses the deck word "rely". */
function readingTask(): TaskContent {
  const task = fixture('b1-reading-multiple-choice-0001');
  task.stimulus = {
    kind: 'text',
    title: 'The old map',
    paragraphs: [{ text: 'We left early. Everyone relied on the old map! It was a cosy trip.' }],
  };
  return task;
}

function show(task: TaskContent, repos: Repositories = createMemoryRepositories()) {
  const score: TaskScore = {
    correct: 0,
    extraAnswers: 0,
    penalty: 0,
    points: 0,
    maxPoints: task.items.length,
    items: [],
  };
  const attempt: Attempt = {
    id: 'a1',
    mode: 'task',
    level: 'B1',
    activity: task.activity,
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: [{ taskId: task.id, answers: {}, plays: 0 }],
  };
  return renderRoute({
    path: '/',
    routes: { '/': <TaskReview task={task} score={score} attempt={attempt} /> },
    repos,
    vocabulary,
  });
}

async function turnOnAddWords() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Add words' }));
  return user;
}

it('shows the reading text in the review, with the gaps filled with the correct sentences', () => {
  show(fixture('b1-reading-gapped-text-0001'));
  const text = screen.getByRole('region', { name: 'A short story' });
  expect(text).toHaveTextContent('Sentence 1 is short it was very cold. Sentence 2 is short');
  expect(text).not.toHaveTextContent('{{gap');
});

it('keeps the paragraphs of a matching reading task in its items', () => {
  show(fixture('b1-reading-matching-0001'));
  expect(screen.getByText(/Tom opened the box and found a red bike/)).toBeInTheDocument();
});

it('makes the words controls only after turning on "Add words"', async () => {
  show(readingTask());
  expect(screen.queryByRole('button', { name: 'relied' })).toBeNull();
  const toggle = screen.getByRole('button', { name: 'Add words' });
  expect(toggle).toHaveAttribute('aria-pressed', 'false');

  const user = await turnOnAddWords();
  expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Tap a word to add it to your vocabulary.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'relied' })).toBeInTheDocument();

  await user.click(toggle);
  expect(screen.queryByRole('button', { name: 'relied' })).toBeNull();
});

it('adds a deck word to the reviews as a recognise card added by the user', async () => {
  const { repos } = show(readingTask());
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'relied' }));

  const dialog = await screen.findByRole('dialog', { name: 'rely' });
  expect(within(dialog).getByText('to depend on someone or something')).toBeInTheDocument();
  expect(within(dialog).getByText('confiar, depender')).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'Add to my reviews' }));

  expect(await within(dialog).findByText('Added to your reviews.')).toBeInTheDocument();
  const cards = await repos.vocab.listCards();
  expect(cards).toHaveLength(1);
  expect(cards[0]).toMatchObject({
    wordId: 'b1-word-rely-verb',
    kind: 'recognise',
    source: 'deck',
    addedByUser: true,
  });
  expect(cards[0]?.fsrs.state).toBe(0);
  expect(cards[0]?.fsrs.due).toBe(cards[0]?.createdAt);
});

it('does not add a deck word twice', async () => {
  const repos = createMemoryRepositories();
  await repos.vocab.saveCard({
    id: 'c1',
    wordId: 'b1-word-rely-verb',
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    fsrs: newFsrsState(1),
    createdAt: 1,
  });
  show(readingTask(), repos);
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'relied' }));

  const dialog = await screen.findByRole('dialog', { name: 'rely' });
  expect(
    await within(dialog).findByText('This word is already in your reviews.'),
  ).toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Add to my reviews' })).toBeNull();
  expect(await repos.vocab.listCards()).toHaveLength(1);
});

it('creates an own word from the transcript, with its sentence, and only its recognise card', async () => {
  const { repos } = show(fixture('b1-listening-sentence-completion-0001'));
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'packed' }));

  const dialog = await screen.findByRole('dialog', { name: 'packed' });
  expect(within(dialog).getByText('Yes, I ___ my bag last night.')).toBeInTheDocument();
  const word = within(dialog).getByLabelText('Word (base form)');
  expect(word).toHaveValue('packed');

  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('Write the translation.');
  expect(await repos.vocab.listOwnWords()).toHaveLength(0);

  await user.clear(word);
  await user.type(word, 'pack');
  await user.type(within(dialog).getByLabelText('Spanish translation'), 'hacer la maleta');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));

  expect(await within(dialog).findByText('Added to your reviews.')).toBeInTheDocument();
  const words = await repos.vocab.listOwnWords();
  expect(words).toHaveLength(1);
  expect(words[0]).toMatchObject({
    level: 'B1',
    word: 'pack',
    translation: 'hacer la maleta',
    example: 'Yes, I ___ my bag last night.',
    answer: 'packed',
    createdFrom: { activity: 'listening', taskId: 'b1-listening-sentence-completion-0001' },
  });
  expect(words[0]?.definition).toBeUndefined();
  expect(words[0]?.id.startsWith('own-')).toBe(true);
  const cards = await repos.vocab.listCards();
  expect(cards).toEqual([
    expect.objectContaining({
      wordId: words[0]?.id,
      kind: 'recognise',
      source: 'own',
      addedByUser: true,
    }),
  ]);
});

it('saves an own word without a sentence when the sentence is only that word', async () => {
  const task = fixture('b1-listening-sentence-completion-0001');
  if (task.stimulus?.kind !== 'audio') throw new Error('audio fixture expected');
  task.stimulus.script[0] = { ...task.stimulus.script[0]!, text: 'Goodbye!' };
  const { repos } = show(task);
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'Goodbye' }));

  const dialog = await screen.findByRole('dialog', { name: 'Goodbye' });
  await user.type(within(dialog).getByLabelText('Spanish translation'), 'adiós');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));

  await within(dialog).findByText('Added to your reviews.');
  const [word] = await repos.vocab.listOwnWords();
  expect(word?.word).toBe('goodbye');
  expect(word?.example).toBeUndefined();
  const cards = await repos.vocab.listCards();
  expect(cards.map((c) => c.kind)).toEqual(['recognise']);
});

it('does not create an own word the learner already has', async () => {
  const repos = createMemoryRepositories();
  await repos.vocab.saveOwnWord({
    id: newOwnWordId(),
    level: 'B1',
    word: 'cosy',
    translation: 'acogedor',
    createdFrom: { activity: 'reading', taskId: 'b1-reading-matching-0001' },
    createdAt: 1,
  });
  show(readingTask(), repos);
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'cosy' }));

  const dialog = await screen.findByRole('dialog', { name: 'cosy' });
  expect(
    await within(dialog).findByText('This word is already in your reviews.'),
  ).toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Save' })).toBeNull();
});

it('lets the learner tap the paragraphs of a matching task and returns focus on closing', async () => {
  show(fixture('b1-reading-matching-0001'));
  const user = await turnOnAddWords();
  const bike = screen.getByRole('button', { name: 'bike' });
  await user.click(bike);

  const dialog = await screen.findByRole('dialog', { name: 'bike' });
  expect(within(dialog).getByText('Tom opened the box and found a red ___.')).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(bike).toHaveFocus();
});

it('closes the dialog with Escape', async () => {
  show(readingTask());
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'relied' }));
  await screen.findByRole('dialog', { name: 'rely' });
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('shows the add-words controls in Spanish', async () => {
  await initI18n('es');
  show(readingTask());
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Añadir palabras' }));
  await user.click(screen.getByRole('button', { name: 'relied' }));
  const dialog = await screen.findByRole('dialog', { name: 'rely' });
  expect(within(dialog).getByRole('button', { name: 'Añadir a mis repasos' })).toBeInTheDocument();
});

it('opens the sheet as a modal dialog, so the page behind it is inert', async () => {
  const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
  show(readingTask());
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'relied' }));
  const dialog = await screen.findByRole('dialog', { name: 'rely' });
  expect(dialog.tagName).toBe('DIALOG');
  expect(showModal).toHaveBeenCalledTimes(1);
  expect(showModal.mock.contexts[0]).toBe(dialog);
  showModal.mockRestore();
});

it('recognises an own word the learner already has from an inflected form', async () => {
  const repos = createMemoryRepositories();
  await repos.vocab.saveOwnWord({
    id: newOwnWordId(),
    level: 'B1',
    word: 'pack',
    translation: 'hacer la maleta',
    createdFrom: { activity: 'listening', taskId: 'b1-listening-sentence-completion-0001' },
    createdAt: 1,
  });
  show(fixture('b1-listening-sentence-completion-0001'), repos);
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'packed' }));

  const dialog = await screen.findByRole('dialog', { name: 'packed' });
  expect(
    await within(dialog).findByText('This word is already in your reviews.'),
  ).toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Save' })).toBeNull();
});

it('switches to the deck word when the confirmed base form is in a deck', async () => {
  const { repos } = show(fixture('b1-listening-sentence-completion-0001'));
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'packed' }));

  const dialog = await screen.findByRole('dialog', { name: 'packed' });
  const word = within(dialog).getByLabelText('Word (base form)');
  await user.clear(word);
  await user.type(word, 'Rely');
  await user.type(within(dialog).getByLabelText('Spanish translation'), 'confiar');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));

  expect(await within(dialog).findByText('to depend on someone or something')).toBeInTheDocument();
  expect(await repos.vocab.listOwnWords()).toHaveLength(0);
  await user.click(within(dialog).getByRole('button', { name: 'Add to my reviews' }));
  await within(dialog).findByText('Added to your reviews.');
  const cards = await repos.vocab.listCards();
  expect(cards).toEqual([
    expect.objectContaining({ wordId: 'b1-word-rely-verb', source: 'deck', addedByUser: true }),
  ]);
});

it('never offers the add button while checking a deck word reached from the own-word form', async () => {
  const repos = createMemoryRepositories();
  await repos.vocab.saveCard({
    id: 'c1',
    wordId: 'b1-word-rely-verb',
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    fsrs: newFsrsState(1),
    createdAt: 1,
  });
  const realListCards = repos.vocab.listCards.bind(repos.vocab);
  let release: (() => void) | undefined;
  let hold = false;
  vi.spyOn(repos.vocab, 'listCards').mockImplementation(async () => {
    // Reads while opening the dialog are immediate; the re-check after switching is held.
    if (hold) await new Promise<void>((resolve) => (release = resolve));
    return realListCards();
  });
  show(fixture('b1-listening-sentence-completion-0001'), repos);
  const user = await turnOnAddWords();
  await user.click(screen.getByRole('button', { name: 'packed' }));

  const dialog = await screen.findByRole('dialog', { name: 'packed' });
  const word = await within(dialog).findByLabelText('Word (base form)');
  await user.clear(word);
  await user.type(word, 'Rely');
  await user.type(within(dialog).getByLabelText('Spanish translation'), 'confiar');
  hold = true;
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));

  await within(dialog).findByText('to depend on someone or something');
  expect(within(dialog).queryByRole('button', { name: 'Add to my reviews' })).toBeNull();
  await waitFor(() => expect(release).toBeDefined());
  hold = false;
  release?.();
  expect(
    await within(dialog).findByText('This word is already in your reviews.'),
  ).toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Add to my reviews' })).toBeNull();
  expect(await repos.vocab.listCards()).toHaveLength(1);
});
