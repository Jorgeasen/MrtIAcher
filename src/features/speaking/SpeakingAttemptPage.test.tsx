import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Rubric } from '../../content/rubric';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { oralRubricFixture } from '../../test/fixtures/speaking/rubric';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { renderRoute } from '../../test/renderRoute';
import { SpeakingAttemptPage } from './SpeakingAttemptPage';

const rubric = vi.hoisted(() => ({ current: undefined as Rubric | undefined }));
vi.mock('../../content/rubrics', () => ({ getRubric: () => rubric.current }));

const catalog = createContentCatalog({ ...speakingFixtureFiles, ...writingFixtureFiles });
const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
const DIALOGUE = 'b1-speaking-oral-dialogue-0001';
const MEDIATION = 'b1-mediation-oral-mediation-0001';

beforeEach(() => {
  rubric.current = oralRubricFixture;
});
afterEach(() => {
  vi.restoreAllMocks();
});

function finished(
  taskIds: string[],
  extra: Partial<Attempt['tasks'][number]> = {},
  mode: Attempt['mode'] = 'task',
): Attempt {
  return {
    id: 'att-1',
    mode,
    level: 'B1',
    activity: 'speaking',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: taskIds.map((taskId) => ({
      taskId,
      answers: {},
      plays: 0,
      grading: { status: 'pending' as const, marks: {} },
      ...extra,
    })),
  };
}

async function open(
  attempt: Attempt | undefined,
  repos: Repositories = createMemoryRepositories(),
) {
  if (attempt) await repos.attempts.save(attempt);
  const view = renderRoute({
    path: '/speaking/attempt/att-1',
    routes: { '/speaking/attempt/:attemptId': <SpeakingAttemptPage /> },
    catalog,
    repos,
  });
  return view;
}

function paste(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: "Claude's answer" }), {
    target: { value: text },
  });
}

const MONO_BLOCK = `Well done.

MRTIACHER-MARKS
task: ${MONOLOGUE}
task-fulfilment: 8
organisation: 7
phonological-control: 6.5
range: 6.5
accuracy: 5
END-MARKS`;

it('says when the attempt does not exist', async () => {
  await open(undefined);
  expect(await screen.findByText('This attempt was not found.')).toBeInTheDocument();
});

it('sends an attempt still in progress back to it', async () => {
  await open({
    ...finished([MONOLOGUE, DIALOGUE, MEDIATION], {}, 'section'),
    status: 'in-progress',
  });
  expect(await screen.findByText('This practice has not finished yet.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute(
    'href',
    '/speaking/section',
  );
});

it("puts Claude's phonological estimate aside until the learner assesses themselves", async () => {
  const repos = createMemoryRepositories();
  await repos.recordings.save(
    {
      id: 'rec-1',
      attemptId: 'att-1',
      createdAt: 1,
      mimeType: 'audio/webm',
      durationMs: 1000,
      data: new Uint8Array([1, 2]).buffer,
    },
    [],
  );
  await open(finished([MONOLOGUE], { recordingId: 'rec-1' }), repos);
  expect(
    await screen.findByRole('button', { name: 'Copy examiner pass (voice)' }),
  ).toBeInTheDocument();

  paste(MONO_BLOCK);
  await userEvent.click(screen.getByRole('button', { name: 'Read marks' }));
  expect(
    screen.getByText("Phonological control: 6.5 (Claude's estimate: you confirm it yourself)"),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save marks' }));
  await screen.findByText('Marks saved');

  let stored = (await repos.attempts.get('att-1'))?.tasks[0]?.grading;
  expect(stored?.status).toBe('pending');
  expect(stored?.marks).toEqual({ 'task-fulfilment': 8, organisation: 7, range: 6.5, accuracy: 5 });
  expect(stored?.suggested).toEqual({ 'phonological-control': 6.5 });

  const self = await screen.findByRole('region', { name: 'Phonological control: Weekends' });
  expect(await within(self).findByLabelText('Your recording')).toBeInTheDocument();
  expect(
    within(self).getByText('oral-monologue phonological-control band 10 descriptor.'),
  ).toBeInTheDocument();
  expect(within(self).getByText("Claude's estimate: 6.5")).toBeInTheDocument();
  const select = within(self).getByRole('combobox', { name: 'Your band' });
  expect(select).toHaveValue('6.5');
  expect(
    screen.getByText('Waiting for your phonological control self-assessment'),
  ).toBeInTheDocument();

  await userEvent.selectOptions(select, '7');
  // Nothing is stored until the learner confirms.
  stored = (await repos.attempts.get('att-1'))?.tasks[0]?.grading;
  expect(stored?.marks['phonological-control']).toBeUndefined();

  await userEvent.click(within(self).getByRole('button', { name: 'Save my assessment' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Results' })).toBeInTheDocument();
  stored = (await repos.attempts.get('att-1'))?.tasks[0]?.grading;
  expect(stored).toMatchObject({
    status: 'graded',
    marks: { 'phonological-control': 7 },
    selfAssessed: ['phonological-control'],
    suggested: { 'phonological-control': 6.5 },
    feedback: MONO_BLOCK,
  });
  expect(screen.getByText('Phonological control: 7 (self-assessed)')).toBeInTheDocument();
  expect(screen.getByText('Total: 33.5/50')).toBeInTheDocument();
  expect(screen.getByText('Counted twice (two examiners): 67/100')).toBeInTheDocument();
});

it('lets the learner assess from memory when the recording is gone or was never made', async () => {
  await open(finished([MONOLOGUE, DIALOGUE, MEDIATION], { recordingId: 'gone' }, 'section'));
  const mono = await screen.findByRole('region', { name: 'Phonological control: Weekends' });
  expect(
    await within(mono).findByText('The recording is not available on this device.'),
  ).toBeInTheDocument();
  expect(within(mono).getByRole('combobox', { name: 'Your band' })).toHaveValue('');
  // Oral mediation has no phonological control.
  expect(
    screen.queryByRole('region', { name: 'Phonological control: The new swimming pool' }),
  ).toBeNull();

  await userEvent.click(within(mono).getByRole('button', { name: 'Save my assessment' }));
  expect(within(mono).getByRole('alert')).toHaveTextContent('Choose a band');
});

it('says there is no recording to listen to for a dialogue practised without one', async () => {
  await open(finished([DIALOGUE]));
  const region = await screen.findByRole('region', {
    name: 'Phonological control: A party for a friend',
  });
  expect(within(region).getByText(/There is no recording of this task/)).toBeInTheDocument();
});

it('enters the other criteria by hand, never phonological control', async () => {
  const repos = createMemoryRepositories();
  await open(finished([MONOLOGUE]), repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Enter marks manually' }));
  const manual = screen.getByRole('group', { name: 'Marks for Weekends' });
  expect(within(manual).queryByRole('combobox', { name: 'Phonological control' })).toBeNull();
  for (const name of ['Task fulfilment', 'Organisation', 'Range and variety', 'Accuracy']) {
    await userEvent.selectOptions(within(manual).getByRole('combobox', { name }), '8');
  }
  await userEvent.click(within(manual).getByRole('button', { name: 'Save marks' }));
  await vi.waitFor(async () => {
    const stored = (await repos.attempts.get('att-1'))?.tasks[0]?.grading;
    expect(stored?.marks).toEqual({
      'task-fulfilment': 8,
      organisation: 8,
      range: 8,
      accuracy: 8,
    });
    expect(stored?.status).toBe('pending');
  });
});

it('grades an oral mediation straight from the pasted marks', async () => {
  await open(finished([MEDIATION]));
  await screen.findByRole('textbox', { name: "Claude's answer" });
  paste(`MRTIACHER-MARKS
task: ${MEDIATION}
mediation-task: 8
mediation-strategies: 6.5
END-MARKS`);
  await userEvent.click(screen.getByRole('button', { name: 'Read marks' }));
  expect(screen.queryByRole('region', { name: /^Phonological control/ })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Save marks' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Results' })).toBeInTheDocument();
  expect(screen.getByText('Oral mediation: 14.5/20')).toBeInTheDocument();
});

it('hides the pass and the band guide while the rubric has no oral descriptors', async () => {
  rubric.current = { level: 'B1', written: {} };
  await open(finished([MONOLOGUE]));
  expect(await screen.findByText(/speaking rubric is not available yet/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy examiner pass (voice)' })).toBeNull();
  const self = screen.getByRole('region', { name: 'Phonological control: Weekends' });
  expect(within(self).getByText('The band guide is not available yet.')).toBeInTheDocument();
});

async function openWithRecording() {
  const repos = createMemoryRepositories();
  await repos.recordings.save(
    {
      id: 'rec-1',
      attemptId: 'att-1',
      createdAt: 1,
      mimeType: 'audio/webm',
      durationMs: 1000,
      data: new Uint8Array([1, 2]).buffer,
    },
    [],
  );
  await open(finished([MONOLOGUE], { recordingId: 'rec-1' }), repos);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete recording' }));
  return repos;
}

it('self-assessment: one tap does not delete the recording', async () => {
  const repos = await openWithRecording();
  expect(screen.getByText("Delete this recording? This can't be undone.")).toBeInTheDocument();
  expect(await repos.recordings.get('rec-1')).toBeDefined();
});

it('self-assessment: confirming deletes it and falls back to the not-available state', async () => {
  const repos = await openWithRecording();
  await userEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
  expect(
    await screen.findByText('The recording is not available on this device.'),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText('Your recording')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete recording' })).toBeNull();
  expect(await repos.recordings.get('rec-1')).toBeUndefined();
  expect(screen.getByRole('combobox', { name: 'Your band' })).toBeInTheDocument();
});

it('self-assessment: cancelling keeps the recording', async () => {
  const repos = await openWithRecording();
  await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));
  expect(screen.getByLabelText('Your recording')).toBeInTheDocument();
  expect(await repos.recordings.get('rec-1')).toBeDefined();
});
