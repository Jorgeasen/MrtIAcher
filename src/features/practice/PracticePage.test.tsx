import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { createContentCatalog, createLazyContentCatalog } from '../../content/contentCatalog';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { fixtureFiles } from '../../test/fixtures/content';
import { renderApp } from '../../test/renderApp';

const catalog = createContentCatalog(fixtureFiles);

async function pick(label: string, value: string) {
  await userEvent.selectOptions(screen.getByLabelText(label), value);
}

it('scores a matching task and shows the review; the attempt is completed', async () => {
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const { repos } = renderApp({ catalog });
  await screen.findByLabelText('Item 1');
  const keys = { '1': 'A', '2': 'C', '3': 'F', '4': 'D', '5': 'E', '6': 'B' };
  for (const [id, option] of Object.entries(keys)) await pick(`Item ${id}`, option);
  await userEvent.click(screen.getByRole('button', { name: 'Check answers' }));

  expect(await screen.findByText('6 of 6 correct')).toBeInTheDocument();
  expect(screen.getByText('The paragraph talks about "A new bike".')).toBeInTheDocument();
  const [done] = await repos.attempts.listRecent('reading', 5);
  expect(done?.status).toBe('completed');
  expect(done?.tasks[0]?.score?.correct).toBe(6);
  expect(await repos.attempts.getInProgress('reading')).toBeUndefined();
});

it('shows the task in a skill header: crumb, the only h1 and the chips', async () => {
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  renderApp({ catalog });
  await screen.findByLabelText('Item 1');
  const [h1] = screen.getAllByRole('heading', { level: 1 });
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  const header = h1!.closest('header')!;
  expect(within(header).getByText(/^Reading · Part \d$/)).toBeInTheDocument();
  expect(within(header).getByText('Matching')).toBeInTheDocument();
  expect(within(header).getByText('6 questions')).toBeInTheDocument();
  expect(within(header).getByText('B1')).toBeInTheDocument();
});

it('warns about an option used twice and reflects the penalty in the review', async () => {
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  renderApp({ catalog });
  await screen.findByLabelText('Item 1');
  await pick('Item 1', 'A'); // correct
  await pick('Item 2', 'A'); // wrong, repeats A
  expect(
    (await screen.findAllByText('Option A is used more than once — in the exam this costs 1 point'))
      .length,
  ).toBeGreaterThan(0);
  // the warning does not block
  await userEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  expect(await screen.findByText('1 of 6 correct')).toBeInTheDocument();
  expect(screen.getByText('Extra answers: 1')).toBeInTheDocument();
  expect(screen.getByText('Points: 0 of 6')).toBeInTheDocument();
});

it('accepts a variant in a sentence-completion task', async () => {
  window.location.hash = '#/listening/practice/b1-listening-sentence-completion-0001';
  renderApp({ catalog });
  const input = await screen.findByLabelText('Answer 1');
  await userEvent.type(input, ' Suitcase. ');
  await userEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  expect(await screen.findByText('1 of 10 correct')).toBeInTheDocument();
});

it('fills gaps in place with focusable selects', async () => {
  window.location.hash = '#/reading/practice/b1-reading-gapped-text-0001';
  renderApp({ catalog });
  const gap = await screen.findByLabelText('Gap 1');
  expect(gap.tagName).toBe('SELECT');
  await userEvent.selectOptions(gap, 'A');
  expect(gap).toHaveValue('A');
});

it('answers a multiple-choice task with radios', async () => {
  window.location.hash = '#/reading/practice/b1-reading-multiple-choice-0001';
  const { repos } = renderApp({ catalog });
  const group = (await screen.findAllByRole('radiogroup'))[0] as HTMLElement;
  await userEvent.click(within(group).getAllByRole('radio')[0] as HTMLElement);
  await userEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  await screen.findByText(/of 10 correct/);
  expect((await repos.attempts.listRecent('reading', 1)).length).toBe(1);
});

it('keeps answers across a reload and offers to continue', async () => {
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const repos = createMemoryRepositories();
  const first = renderApp({ catalog, repos });
  await screen.findByLabelText('Item 1');
  await pick('Item 1', 'A');
  first.unmount();

  window.location.hash = '#/reading';
  renderApp({ catalog, repos });
  const cont = await screen.findByRole('link', { name: 'Continue' });
  await userEvent.click(cont);
  expect(await screen.findByLabelText('Item 1')).toHaveValue('A');
  expect(await repos.attempts.getInProgress('reading')).toBeDefined();
});

it('asks before replacing an attempt in progress and abandons the discarded one', async () => {
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const repos = createMemoryRepositories();
  const first = renderApp({ catalog, repos });
  await screen.findByLabelText('Item 1');
  const old = await repos.attempts.getInProgress('reading');
  first.unmount();

  window.location.hash = '#/reading/practice/b1-reading-gapped-text-0001';
  render(<App repos={repos} persistent catalog={catalog} />);
  expect(await screen.findByText(/already have a task in progress/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Discard and start new' }));
  await screen.findByLabelText('Gap 1');
  expect((await repos.attempts.get(old!.id))?.status).toBe('abandoned');
  expect((await repos.attempts.getInProgress('reading'))?.tasks[0]?.taskId).toBe(
    'b1-reading-gapped-text-0001',
  );
});

it('shows a clear message for an unknown task', async () => {
  window.location.hash = '#/reading/practice/nope-0001';
  renderApp({ catalog });
  expect(await screen.findByText('This task was not found')).toBeInTheDocument();
});

it('stays on the task and shows the save error when checking cannot be saved', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const { repos } = renderApp({ catalog });
  await screen.findByLabelText('Item 1');
  repos.attempts.save = () => Promise.reject(new Error('quota'));
  await userEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  expect(await screen.findByText('Your last change could not be saved')).toBeInTheDocument();
  expect(screen.queryByText(/of 6 correct/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Check answers' })).toBeEnabled();
});

it('shows an error with a way back when the attempt cannot be loaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const repos = createMemoryRepositories();
  repos.attempts.getInProgress = () => Promise.reject(new Error('idb'));
  renderApp({ catalog, repos });
  expect(await screen.findByText('Could not load your data')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '#/reading');
});

it('shows an error with a way back when the review cannot be loaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.location.hash = '#/reading/practice/b1-reading-matching-0001/review/zzz';
  const repos = createMemoryRepositories();
  repos.attempts.get = () => Promise.reject(new Error('idb'));
  renderApp({ catalog, repos });
  expect(await screen.findByText('Could not load your data')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back' })).toBeInTheDocument();
});

async function inProgressReading() {
  const repos = createMemoryRepositories();
  await repos.attempts.save({
    id: 'old',
    mode: 'task',
    level: 'B1',
    activity: 'reading',
    status: 'in-progress',
    startedAt: 1,
    tasks: [{ taskId: 'b1-reading-matching-0001', answers: {}, plays: 0 }],
  });
  return repos;
}

it('a topic button with an attempt in progress asks before replacing it', async () => {
  window.location.hash = '#/reading';
  const repos = await inProgressReading();
  renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Gapped text' }));
  expect(await screen.findByText(/already have a task in progress/i)).toBeInTheDocument();
  expect((await repos.attempts.getInProgress('reading'))?.id).toBe('old');
});

it('"Surprise me" with an attempt in progress never leaves two in progress', async () => {
  window.location.hash = '#/reading';
  const repos = await inProgressReading();
  renderApp({ catalog, repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Surprise me' }));
  await screen.findByText(/already have a task in progress|Check answers/);
  expect((await repos.attempts.getInProgress('reading'))?.id).toBe('old');
  expect((await repos.attempts.get('old'))?.status).toBe('in-progress');
});

it('persists listening plays through the practice page', async () => {
  window.location.hash = '#/listening/practice/b1-listening-matching-0002';
  const { repos, container } = renderApp({ catalog });
  await screen.findByLabelText('Item 1');
  fireEvent.ended(container.querySelector('audio') as HTMLAudioElement);
  await screen.findByText('Played 1 time · in the exam: 2');
  expect((await repos.attempts.getInProgress('listening'))?.tasks[0]?.plays).toBe(1);
});

it('keeps the attempt in progress after a failed check, and a later check completes it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const { repos } = renderApp({ catalog });
  await screen.findByLabelText('Item 1');
  await pick('Item 1', 'A');
  const realSave = repos.attempts.save.bind(repos.attempts);
  repos.attempts.save = () => {
    repos.attempts.save = realSave;
    return Promise.reject(new Error('quota'));
  };
  await userEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  await screen.findByText('Your last change could not be saved');

  await pick('Item 2', 'C');
  const stored = await repos.attempts.getInProgress('reading');
  expect(stored?.status).toBe('in-progress');
  expect(stored?.tasks[0]?.score).toBeUndefined();
  expect(stored?.tasks[0]?.answers).toEqual({ '1': 'A', '2': 'C' });

  await userEvent.click(screen.getByRole('button', { name: 'Check answers' }));
  expect(await screen.findByText('2 of 6 correct')).toBeInTheDocument();
  expect((await repos.attempts.listRecent('reading', 1))[0]?.status).toBe('completed');
});

/** A catalog whose task bodies arrive only when `release` is called (or fail with `fail`). */
function gatedCatalog() {
  const path = '/content/b1/reading/b1-reading-matching-0001.json';
  const files = createContentCatalog(fixtureFiles);
  const ref = files.findRef('b1-reading-matching-0001');
  if (!ref) throw new Error('fixture');
  let release: () => void = () => undefined;
  let fail: () => void = () => undefined;
  let calls = 0;
  const catalog = createLazyContentCatalog({
    index: [ref],
    loaders: {
      [path]: () => {
        calls += 1;
        return new Promise((resolve, reject) => {
          release = () => resolve(fixtureFiles[path]);
          fail = () => reject(new Error('Failed to fetch'));
        });
      },
    },
  });
  return { catalog, release: () => release(), fail: () => fail(), calls: () => calls };
}

it('practice page shows the task after loading', async () => {
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const gated = gatedCatalog();
  renderApp({ catalog: gated.catalog });
  expect(await screen.findByText('Loading…')).toBeInTheDocument();
  await vi.waitFor(() => expect(gated.calls()).toBe(1));
  expect(screen.queryByLabelText('Item 1')).not.toBeInTheDocument();
  act(() => gated.release());
  expect(await screen.findByLabelText('Item 1')).toBeInTheDocument();
});

it('shows a retry button when loading fails', async () => {
  window.location.hash = '#/reading/practice/b1-reading-matching-0001';
  const gated = gatedCatalog();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  renderApp({ catalog: gated.catalog });
  await vi.waitFor(() => expect(gated.calls()).toBe(1));
  act(() => gated.fail());
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this content');
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await vi.waitFor(() => expect(gated.calls()).toBe(2));
  act(() => gated.release());
  expect(await screen.findByLabelText('Item 1')).toBeInTheDocument();
});
