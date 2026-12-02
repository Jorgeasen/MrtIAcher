import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { renderRoute } from '../../test/renderRoute';
import { applyGrading } from '../grading/gradingHelpers';
import { WritingAttemptPage } from './WritingAttemptPage';

const catalog = createContentCatalog(writingFixtureFiles);
const P = 'b1-writing-written-production-0001';
const C = 'b1-writing-written-coproduction-mediation-0001';

afterEach(() => {
  vi.restoreAllMocks();
});

function handedIn(mode: Attempt['mode'] = 'section'): Attempt {
  const ids = mode === 'section' ? [P, C] : [C];
  return {
    id: 'att-1',
    mode,
    level: 'B1',
    activity: 'writing',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: ids.map((taskId) => ({
      taskId,
      answers: {},
      plays: 0,
      text: `My answer to ${taskId}`,
      medium: 'typed' as const,
      grading: { status: 'pending' as const, marks: {} },
    })),
  };
}

async function open(
  attempt: Attempt | undefined,
  repos: Repositories = createMemoryRepositories(),
) {
  if (attempt) await repos.attempts.save(attempt);
  return renderRoute({
    path: '/writing/attempt/att-1',
    routes: { '/writing/attempt/:attemptId': <WritingAttemptPage /> },
    catalog,
    repos,
  });
}

const ANSWER = `Good effort.

MRTIACHER-MARKS
task: ${P}
task-fulfilment: 7
organisation: 6.5
range: 5
accuracy: 8
END-MARKS

MRTIACHER-MARKS
task: ${C}
task-fulfilment: 9
organisation: 8
range: 7
accuracy: 6.5
mediation-task: 5
mediation-strategies: 4
END-MARKS`;

it('reminds the learner to attach the photo only when a task is on paper', async () => {
  const hint = /Attach a photo of your handwritten text/;
  const typed = await open(handedIn());
  expect(await screen.findByRole('button', { name: 'Copy package' })).toBeInTheDocument();
  expect(screen.queryByText(hint)).not.toBeInTheDocument();
  typed.unmount();
  const paper = handedIn();
  await open({
    ...paper,
    tasks: paper.tasks.map((t, i) => (i === 0 ? { ...t, medium: 'paper' as const } : t)),
  });
  expect(await screen.findByText(hint)).toHaveTextContent('attach Task 1 first, then Task 2');
});

it('says when the attempt does not exist', async () => {
  await open(undefined);
  expect(await screen.findByText('This attempt was not found.')).toBeInTheDocument();
});

it('sends an attempt that is still being written back to it', async () => {
  await open({
    ...handedIn(),
    status: 'in-progress',
    tasks: handedIn().tasks.map((t) => ({ ...t, grading: undefined })),
  });
  expect(await screen.findByText('This attempt has not been handed in yet.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute(
    'href',
    '/writing/section',
  );
});

it('copies one package for the section, reads the pasted answer and shows the results', async () => {
  const user = userEvent.setup();
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const { repos } = await open(handedIn());

  await user.click(await screen.findByRole('button', { name: 'Copy package' }));
  const pkg = writeText.mock.calls[0]?.[0] ?? '';
  expect(pkg).toContain(`task: ${P}`);
  expect(pkg).toContain(`task: ${C}`);
  expect(pkg).toContain(`My answer to ${C}`);
  expect(await screen.findByText(/Copied/)).toBeInTheDocument();

  fireEvent.change(screen.getByRole('textbox', { name: "Claude's answer" }), {
    target: { value: ANSWER },
  });
  await user.click(screen.getByRole('button', { name: 'Read marks' }));
  expect((await repos.attempts.get('att-1'))?.tasks[0]?.grading?.status).toBe('pending');
  await user.click(screen.getByRole('button', { name: 'Save marks' }));

  expect(await screen.findByText('Section mark: 7.1 / 10')).toBeInTheDocument();
  const saved = await repos.attempts.get('att-1');
  expect(saved?.tasks.map((t) => t.grading?.status)).toEqual(['graded', 'graded']);
  expect(saved?.tasks[1]?.grading).toMatchObject({
    source: 'parsed',
    feedback: ANSWER,
    marks: { 'mediation-strategies': 4, accuracy: 6.5 },
  });
  expect(screen.getByRole('button', { name: 'Re-grade' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy package' })).not.toBeInTheDocument();
});

it('grades a practice task by hand', async () => {
  const user = userEvent.setup();
  const { repos } = await open(handedIn('task'));
  await user.click(await screen.findByRole('button', { name: 'Enter marks manually' }));
  const group = screen.getByRole('group', { name: 'Marks for Getting to the city centre' });
  for (const name of [
    'Task fulfilment',
    'Organisation',
    'Range and variety',
    'Accuracy',
    'Mediation: task fulfilment',
    'Mediation strategies',
  ]) {
    await user.selectOptions(within(group).getByRole('combobox', { name }), '8');
  }
  await user.click(within(group).getByRole('button', { name: 'Save marks' }));

  expect(await screen.findByText('Total: 32/40')).toBeInTheDocument();
  expect(screen.getByText('Written mediation: 16/20')).toBeInTheDocument();
  expect(screen.queryByText(/Section mark/)).not.toBeInTheDocument();
  expect((await repos.attempts.get('att-1'))?.tasks[0]?.grading).toMatchObject({
    status: 'graded',
    source: 'manual',
  });
});

it('re-grades a graded attempt and overwrites its marks', async () => {
  const user = userEvent.setup();
  const marks = {
    'task-fulfilment': 8,
    organisation: 8,
    range: 8,
    accuracy: 8,
    'mediation-task': 8,
    'mediation-strategies': 8,
  } as const;
  const { repos } = await open(applyGrading(handedIn('task'), C, marks, 'manual', undefined, 3));
  await user.click(await screen.findByRole('button', { name: 'Re-grade' }));
  await user.click(screen.getByRole('button', { name: 'Enter marks manually' }));
  const group = screen.getByRole('group', { name: 'Marks for Getting to the city centre' });
  expect(within(group).getByRole('combobox', { name: 'Accuracy' })).toHaveValue('8');
  await user.selectOptions(within(group).getByRole('combobox', { name: 'Accuracy' }), '2.5');
  await user.click(within(group).getByRole('button', { name: 'Save marks' }));

  expect(await screen.findByText('Total: 26.5/40')).toBeInTheDocument();
  expect((await repos.attempts.get('att-1'))?.tasks[0]?.grading?.marks.accuracy).toBe(2.5);
});

it('keeps what was entered and says so when the marks cannot be saved', async () => {
  const user = userEvent.setup();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const repos = createMemoryRepositories();
  const { repos: r } = await open(handedIn(), repos);
  vi.spyOn(r.attempts, 'save').mockRejectedValue(new Error('disk full'));

  fireEvent.change(await screen.findByRole('textbox', { name: "Claude's answer" }), {
    target: { value: ANSWER },
  });
  await user.click(screen.getByRole('button', { name: 'Read marks' }));
  await user.click(screen.getByRole('button', { name: 'Save marks' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The marks could not be saved');
  expect(screen.getByRole('textbox', { name: "Claude's answer" })).toHaveValue(ANSWER);
  expect((await repos.attempts.get('att-1'))?.tasks[0]?.grading?.status).toBe('pending');
});

it("keeps Claude's feedback when a pasted mark is corrected by hand", async () => {
  const user = userEvent.setup();
  const { repos } = await open(handedIn());
  fireEvent.change(await screen.findByRole('textbox', { name: "Claude's answer" }), {
    target: { value: ANSWER },
  });
  await user.click(screen.getByRole('button', { name: 'Read marks' }));
  await user.click(screen.getByRole('button', { name: 'Save marks' }));
  await user.click(await screen.findByRole('button', { name: 'Re-grade' }));
  await user.click(screen.getByRole('button', { name: 'Enter marks manually' }));
  const group = screen.getByRole('group', { name: 'Marks for A new hobby' });
  await user.selectOptions(within(group).getByRole('combobox', { name: 'Accuracy' }), '2.5');
  await user.click(within(group).getByRole('button', { name: 'Save marks' }));
  await user.click(screen.getByRole('button', { name: 'Back to the results' }));

  const saved = (await repos.attempts.get('att-1'))?.tasks[0]?.grading;
  expect(saved).toMatchObject({ source: 'manual', feedback: ANSWER });
  expect(saved?.marks.accuracy).toBe(2.5);
  const first = screen.getByRole('region', { name: 'A new hobby' });
  await user.click(within(first).getByText("Claude's feedback"));
  expect(within(first).getByText(/Good effort\./)).toBeInTheDocument();
});

it('keeps both marks when two saves run back to back', async () => {
  const user = userEvent.setup();
  const repos = createMemoryRepositories();
  const { repos: r } = await open(handedIn(), repos);
  const realSave = r.attempts.save.bind(r.attempts);
  let releaseFirst: () => void = () => {};
  const firstDone = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  let calls = 0;
  vi.spyOn(r.attempts, 'save').mockImplementation(async (a) => {
    calls += 1;
    if (calls === 1) await firstDone;
    await realSave(a);
  });

  await user.click(await screen.findByRole('button', { name: 'Enter marks manually' }));
  for (const title of ['A new hobby', 'Getting to the city centre']) {
    const group = screen.getByRole('group', { name: `Marks for ${title}` });
    for (const select of within(group).getAllByRole('combobox')) {
      await user.selectOptions(select, '8');
    }
  }
  await user.click(
    within(screen.getByRole('group', { name: 'Marks for A new hobby' })).getByRole('button', {
      name: 'Save marks',
    }),
  );
  await user.click(
    within(screen.getByRole('group', { name: 'Marks for Getting to the city centre' })).getByRole(
      'button',
      { name: 'Save marks' },
    ),
  );
  releaseFirst();

  expect(await screen.findByText('Section mark: 8 / 10')).toBeInTheDocument();
  const saved = await repos.attempts.get('att-1');
  expect(saved?.tasks.map((t) => t.grading?.status)).toEqual(['graded', 'graded']);
});

it('shows the newly pasted bands in an open manual entry', async () => {
  const user = userEvent.setup();
  await open(handedIn());
  await user.click(await screen.findByRole('button', { name: 'Enter marks manually' }));
  const before = screen.getByRole('group', { name: 'Marks for A new hobby' });
  expect(within(before).getByRole('combobox', { name: 'Accuracy' })).toHaveValue('');
  // Only the first task is read cleanly, so the screen stays in grading mode.
  const onlyFirst = ANSWER.slice(0, ANSWER.lastIndexOf('MRTIACHER-MARKS'));
  fireEvent.change(screen.getByRole('textbox', { name: "Claude's answer" }), {
    target: { value: onlyFirst },
  });
  await user.click(screen.getByRole('button', { name: 'Read marks' }));
  const saveParsed = screen
    .getAllByRole('button', { name: 'Save marks' })
    .find((b) => !b.closest('fieldset'));
  if (!saveParsed) throw new Error('no save button for the parsed marks');
  await user.click(saveParsed);
  await screen.findByText('Marks saved');
  const manual = screen
    .getAllByRole('group', { name: 'Marks for A new hobby' })
    .find((g) => !g.closest('section[aria-labelledby]'));
  if (!manual) throw new Error('no manual entry');
  expect(within(manual).getByRole('combobox', { name: 'Accuracy' })).toHaveValue('8');
});
