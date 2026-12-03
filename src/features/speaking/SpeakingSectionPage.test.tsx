import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Rubric } from '../../content/rubric';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { SpeechProvider } from '../../speech/SpeechProvider';
import { fakeSpeech, type FakeSpeech } from '../../test/fakes/speech';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { oralRubricFixture } from '../../test/fixtures/speaking/rubric';
import { renderRoute } from '../../test/renderRoute';
import { newSpeakingTaskAttempt } from './speakingHelpers';
import { SpeakingSectionPage } from './SpeakingSectionPage';
import { lookupOf } from '../../test/taskLookup';

const rubric = vi.hoisted(() => ({ current: undefined as Rubric | undefined }));
vi.mock('../../content/rubrics', () => ({ getRubric: () => rubric.current }));

const catalog = createContentCatalog(speakingFixtureFiles);
const fixtureTasks = lookupOf(speakingFixtureFiles);
const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
const DIALOGUE = 'b1-speaking-oral-dialogue-0001';
const MEDIATION = 'b1-mediation-oral-mediation-0001';
const T0 = new Date('2026-12-02T10:00:00Z').getTime();
const MIN = 60_000;

beforeEach(() => {
  rubric.current = oralRubricFixture;
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

async function open({
  repos = createMemoryRepositories(),
  speech = fakeSpeech(),
}: { repos?: Repositories; speech?: FakeSpeech } = {}) {
  const view = renderRoute({
    path: '/speaking/section',
    routes: {
      '/speaking/section': (
        <SpeechProvider services={speech}>
          <SpeakingSectionPage />
        </SpeechProvider>
      ),
    },
    catalog,
    repos,
  });
  await screen.findByRole('heading', { level: 1 });
  return { ...view, speech };
}

async function startSection() {
  await userEvent.click(await screen.findByRole('button', { name: 'Start section' }));
  await screen.findByRole('heading', { name: /Task 1: Weekends/ });
  // The section clock is a fake setInterval started from an effect that can run after the cards
  // are on screen: wait for it, or a first `advance` would move time with no tick.
  await waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
}

it('prepares the three cards together, then guides the conversation task by task', async () => {
  const { repos, speech } = await open();
  expect(screen.getByText(/20 minutes to prepare the three tasks/)).toBeInTheDocument();
  await startSection();

  const [inProgress] = await Promise.all([repos.attempts.getInProgress('speaking')]);
  expect(inProgress?.mode).toBe('section');
  expect(inProgress?.tasks.map((t) => t.taskId)).toEqual([MONOLOGUE, DIALOGUE, MEDIATION]);

  expect(screen.getByRole('heading', { name: 'Task 2: A party for a friend' })).toBeInTheDocument();
  expect(
    screen.getByRole('heading', { name: 'Task 3: The new swimming pool' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('timer')).toHaveTextContent('Preparation: 20:00');
  expect(screen.getByText('Speaking time: 5–5.5 minutes')).toBeInTheDocument();
  expect(screen.getByText('Speaking time: 5 minutes')).toBeInTheDocument();
  expect(screen.getByText('Speaking time: 2–2.5 minutes')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy examiner pass (voice)' })).toBeInTheDocument();
  expect(screen.getByText(/can take the microphone from claude.ai/)).toBeInTheDocument();
  await userEvent.type(screen.getByRole('textbox', { name: 'Your notes' }), 'party ideas');
  expect(screen.queryByRole('button', { name: 'Start the conversation' })).toBeNull();
  advance(20 * MIN);
  expect(screen.getByText('Preparation time is over.')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Start the conversation' }));
  expect(speech.recorders).toHaveLength(0);
  expect(screen.getByRole('heading', { name: 'Task 1 of 3: Monologue' })).toBeInTheDocument();
  expect(screen.getByRole('timer')).toHaveTextContent('Guide time: 5:30');
  expect(screen.getByRole('textbox', { name: 'Your notes' })).toHaveValue('party ideas');
  expect(screen.getByRole('button', { name: 'Copy examiner pass (voice)' })).toBeInTheDocument();

  // The guide clock never hands in or moves on by itself.
  advance(6 * MIN);
  expect(screen.getByRole('timer')).toHaveTextContent('Guide time: 0:00');
  expect(screen.getByText('The guide time for this task is over.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Task 1 of 3: Monologue' })).toBeInTheDocument();
  expect((await repos.attempts.getInProgress('speaking'))?.id).toBe(inProgress?.id);

  await userEvent.click(screen.getByRole('button', { name: 'Next task' }));
  expect(screen.getByRole('heading', { name: 'Task 2 of 3: Dialogue' })).toBeInTheDocument();
  expect(screen.getByRole('timer')).toHaveTextContent('Guide time: 5:00');
  await userEvent.click(screen.getByRole('button', { name: 'Next task' }));
  expect(screen.getByRole('heading', { name: 'Task 3 of 3: Oral mediation' })).toBeInTheDocument();
  expect(screen.getByRole('timer')).toHaveTextContent('Guide time: 2:30');
  expect(screen.queryByRole('button', { name: 'Next task' })).toBeNull();

  await userEvent.click(screen.getByRole('button', { name: 'Finished' }));
  expect(await screen.findByTestId('location')).toHaveTextContent(
    `/speaking/attempt/${inProgress?.id}`,
  );
  const done = await repos.attempts.get(inProgress?.id ?? '');
  expect(done?.status).toBe('completed');
  expect(done?.tasks.every((t) => t.grading?.status === 'pending')).toBe(true);
  expect(done?.tasks.every((t) => t.recordingId === undefined)).toBe(true);
  expect(done?.tasks[0]?.notes).toBe('party ideas');
});

it('records the whole conversation once and links it to the three tasks', async () => {
  const { repos, speech } = await open();
  await startSection();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Record while I talk' }));
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start the conversation' }));
  expect(await screen.findByRole('status', { name: 'Recording' })).toBeInTheDocument();
  expect(speech.recorders).toHaveLength(1);
  expect(speech.transcribers).toHaveLength(0);

  await userEvent.click(screen.getByRole('button', { name: 'Next task' }));
  expect(speech.recorders).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: 'Finished' }));
  await screen.findByTestId('location');
  expect(speech.recorders[0]?.stopped).toBe(true);
  const [done] = await repos.attempts.listRecent('speaking', 1);
  const ids = done?.tasks.map((t) => t.recordingId) ?? [];
  expect(ids).toHaveLength(3);
  expect(ids[0]).toBeDefined();
  expect(new Set(ids).size).toBe(1);
  expect(await repos.recordings.get(ids[0] ?? '')).toBeDefined();
});

it('says when the speaking rubric is not available yet instead of the pass', async () => {
  rubric.current = { level: 'B1', written: {} };
  await open();
  await startSection();
  expect(screen.queryByRole('button', { name: 'Copy examiner pass (voice)' })).toBeNull();
  expect(screen.getByText(/speaking rubric is not available yet/)).toBeInTheDocument();
});

it('offers to continue a section in progress or to discard it', async () => {
  const repos = createMemoryRepositories();
  const visit = await open({ repos });
  await startSection();
  const first = await repos.attempts.getInProgress('speaking');
  visit.unmount();
  // A new visit finds it.
  const second = await open({ repos });
  const resume = await screen.findByRole('button', { name: 'Continue' });
  expect(screen.getByText('You have a speaking section in progress.')).toBeInTheDocument();
  await userEvent.click(resume);
  expect(await screen.findByRole('heading', { name: /Task 1: Weekends/ })).toBeInTheDocument();
  expect((await repos.attempts.getInProgress('speaking'))?.id).toBe(first?.id);
  second.unmount();

  await open({ repos });
  await userEvent.click(await screen.findByRole('button', { name: 'Discard' }));
  await userEvent.click(await screen.findByRole('button', { name: /Yes/ }));
  expect(await screen.findByRole('button', { name: 'Start section' })).toBeInTheDocument();
  expect(await repos.attempts.getInProgress('speaking')).toBeUndefined();
});

it('does not start a section over a single-task practice in progress', async () => {
  const repos = createMemoryRepositories();
  const task = fixtureTasks.getSpeaking(MONOLOGUE);
  if (!task) throw new Error('fixture');
  await repos.attempts.save(newSpeakingTaskAttempt(task, T0));
  await open({ repos });
  expect(await screen.findByText(/already have a task in progress/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Continue it' })).toHaveAttribute(
    'href',
    `/speaking/practice/${MONOLOGUE}`,
  );
});
