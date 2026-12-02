import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { createContentCatalog, type ContentCatalog } from '../../content/contentCatalog';
import type { Attempt, TaskAttempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { SpeechProvider } from '../../speech/SpeechProvider';
import { fakeSpeech, type FakeSpeech } from '../../test/fakes/speech';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { renderRoute } from '../../test/renderRoute';
import { SpeakingHome } from './SpeakingHome';

const catalog = createContentCatalog(speakingFixtureFiles);
const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
const DIALOGUE = 'b1-speaking-oral-dialogue-0001';
const MEDIATION = 'b1-mediation-oral-mediation-0001';

function open({
  repos = createMemoryRepositories(),
  speech = fakeSpeech(),
  content = catalog,
}: { repos?: Repositories; speech?: FakeSpeech; content?: ContentCatalog } = {}) {
  return renderRoute({
    path: '/speaking',
    routes: {
      '/speaking': (
        <SpeechProvider services={speech}>
          <SpeakingHome />
        </SpeechProvider>
      ),
    },
    catalog: content,
    repos,
  });
}

function entry(taskId: string, graded = false): TaskAttempt {
  return {
    taskId,
    answers: {},
    plays: 0,
    grading: graded
      ? {
          status: 'graded',
          marks: {
            'task-fulfilment': 8,
            interaction: 8,
            'phonological-control': 8,
            range: 8,
            accuracy: 8,
          },
        }
      : { status: 'pending', marks: {} },
  };
}

function done(id: string, tasks: TaskAttempt[], finishedAt: number): Attempt {
  return {
    id,
    mode: 'task',
    level: 'B1',
    activity: 'speaking',
    status: 'completed',
    startedAt: finishedAt - 1000,
    finishedAt,
    tasks,
  };
}

it('shows "coming soon" when the level has no speaking content', async () => {
  open({ content: createContentCatalog({}) });
  expect(await screen.findByText('Coming soon')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Surprise me' })).not.toBeInTheDocument();
});

it('offers the monologue, the dialogue, the oral mediation, surprise me and the section', async () => {
  open();
  expect(await screen.findByRole('heading', { level: 1, name: 'Speaking' })).toBeInTheDocument();
  for (const name of ['Monologue', 'Dialogue', 'Oral mediation', 'Surprise me']) {
    expect(screen.getByRole('button', { name })).toBeInTheDocument();
  }
  expect(
    screen.getByRole('link', { name: 'Full section (3 tasks, 20 min preparation)' }),
  ).toHaveAttribute('href', '/speaking/section');
  expect(screen.queryByText(/cannot record/)).not.toBeInTheDocument();
});

it.each([
  ['Monologue', MONOLOGUE],
  ['Dialogue', DIALOGUE],
  ['Oral mediation', MEDIATION],
])('starts a %s practice', async (name, id) => {
  open();
  await userEvent.click(await screen.findByRole('button', { name }));
  expect(await screen.findByTestId('location')).toHaveTextContent(`/speaking/practice/${id}`);
});

it('surprise me picks any oral task', async () => {
  open();
  await userEvent.click(await screen.findByRole('button', { name: 'Surprise me' }));
  expect(await screen.findByTestId('location')).toHaveTextContent(
    new RegExp(`/speaking/practice/(${MONOLOGUE}|${DIALOGUE}|${MEDIATION})`),
  );
});

it('blocks the section while a slot has no task', async () => {
  const files = Object.fromEntries(
    Object.entries(speakingFixtureFiles).filter(([path]) => !path.includes('/mediation/')),
  );
  open({ content: createContentCatalog(files) });
  expect(
    await screen.findByRole('button', { name: 'Full section (3 tasks, 20 min preparation)' }),
  ).toBeDisabled();
  expect(screen.getByText(/no tasks yet for task 3 \(Oral mediation\)/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Oral mediation' })).not.toBeInTheDocument();
});

it('warns when the browser cannot record', async () => {
  open({ speech: fakeSpeech({ recordingSupported: false }) });
  expect(await screen.findByText(/This browser cannot record audio/)).toBeInTheDocument();
});

it('lists the latest attempts with their status and a link to each', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(done('a1', [entry(MONOLOGUE)], 1000));
  await repos.attempts.save(done('a2', [entry(DIALOGUE, true)], 2000));
  await repos.attempts.save(done('a3', [entry(MEDIATION)], 3000));
  open({ repos });
  const list = await screen.findByRole('list', { name: 'Latest results' });
  const links = within(list).getAllByRole('link');
  expect(links.map((l) => l.textContent)).toEqual([
    'The new swimming pool · pending grading',
    'A party for a friend · 40/50',
    'Weekends · pending grading',
  ]);
  expect(links[0]).toHaveAttribute('href', '/speaking/attempt/a3');
});

it('continues or discards an attempt in progress', async () => {
  const repos = createMemoryRepositories();
  const current: Attempt = {
    ...done('current', [{ taskId: MONOLOGUE, answers: {}, plays: 0 }], 1000),
    status: 'in-progress',
  };
  delete current.finishedAt;
  await repos.attempts.save(current);
  open({ repos });
  const box = await screen.findByRole('region', { name: 'You have an attempt in progress' });
  expect(within(box).getByRole('link', { name: 'Continue' })).toHaveAttribute(
    'href',
    `/speaking/practice/${MONOLOGUE}`,
  );
  await userEvent.click(within(box).getByRole('button', { name: 'Discard' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, discard' }));
  expect((await repos.attempts.get('current'))?.status).toBe('abandoned');
  expect(screen.queryByRole('region', { name: 'You have an attempt in progress' })).toBeNull();
});
