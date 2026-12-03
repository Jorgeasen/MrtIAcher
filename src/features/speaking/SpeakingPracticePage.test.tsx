import { act, cleanup, screen, waitFor } from '@testing-library/react';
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
import { SpeakingPracticePage } from './SpeakingPracticePage';

const rubric = vi.hoisted(() => ({ current: undefined as Rubric | undefined }));
vi.mock('../../content/rubrics', () => ({ getRubric: () => rubric.current }));

const catalog = createContentCatalog(speakingFixtureFiles);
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

/**
 * Like `advance`, but yields to the event loop after every tick inside `act`, so the async work a
 * tick starts (the automatic stop: recorder, saves, end screen) has finished when it returns.
 */
async function advanceAndSettle(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function open(
  id: string,
  {
    repos = createMemoryRepositories(),
    speech = fakeSpeech(),
    transcription = false,
  }: { repos?: Repositories; speech?: FakeSpeech; transcription?: boolean } = {},
) {
  if (transcription) await repos.settings.update({ transcription: true });
  const view = renderRoute({
    path: `/speaking/practice/${id}`,
    routes: {
      '/speaking/practice/:taskId': (
        <SpeechProvider services={speech}>
          <SpeakingPracticePage />
        </SpeechProvider>
      ),
    },
    catalog,
    repos,
  });
  // The header (with «Speaking» as its h1) is there while loading: wait for the task's notes.
  await screen.findByRole('textbox', { name: 'Your notes' });
  // The practice clock is a fake setInterval started from an effect, which can run after the
  // task is on screen: wait for it, or a first `advance` would move time with no tick.
  await waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
  return { ...view, speech };
}

it('says when the task does not exist', async () => {
  renderRoute({
    path: '/speaking/practice/nope',
    routes: { '/speaking/practice/:taskId': <SpeakingPracticePage /> },
    catalog,
  });
  expect(await screen.findByText('This task was not found')).toBeInTheDocument();
});

it('monologue: card, preparation, notes while speaking, recording and the end screen', async () => {
  const { repos, speech } = await open(MONOLOGUE);
  expect(screen.getByRole('heading', { level: 1, name: 'Weekends' })).toBeInTheDocument();
  expect(screen.getByText('Who do you spend your free time with?')).toBeInTheDocument();
  expect(screen.getByText('Speaking time: 5–5.5 minutes')).toBeInTheDocument();
  expect(screen.getByRole('timer')).toHaveTextContent('Preparation: 8:00');
  expect(screen.queryByRole('button', { name: 'Start speaking' })).not.toBeInTheDocument();
  advance(MIN);
  expect(screen.getByRole('timer')).toHaveTextContent('Preparation: 7:00');
  await userEvent.type(screen.getByRole('textbox', { name: 'Your notes' }), 'beach');
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  expect(screen.getByText('Preparation time is over.')).toBeInTheDocument();
  expect(speech.recorders).toHaveLength(0);

  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  expect(speech.recorders[0]?.started).toBe(true);
  expect(await screen.findByRole('status', { name: 'Recording' })).toBeInTheDocument();
  expect(screen.getByRole('timer')).toHaveTextContent('Time left: 5:30');
  expect(screen.getByRole('textbox', { name: 'Your notes' })).toHaveValue('beach');
  expect(screen.queryByRole('button', { name: 'Copy examiner pass (voice)' })).toBeNull();

  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  expect(await screen.findByRole('heading', { name: 'Practice finished' })).toBeInTheDocument();
  expect(speech.recorders[0]?.stopped).toBe(true);
  expect(screen.getByLabelText('Your recording').tagName).toBe('AUDIO');
  expect(screen.queryByRole('heading', { name: 'Transcript' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Copy examiner pass (voice)' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy package' })).toBeNull();

  await userEvent.click(await screen.findByRole('button', { name: 'Go to marks' }));
  const [finished] = await repos.attempts.listRecent('speaking', 1);
  expect(finished?.tasks[0]?.grading).toEqual({ status: 'pending', marks: {} });
  expect(finished?.tasks[0]?.notes).toBe('beach');
  expect(await screen.findByTestId('location')).toHaveTextContent(
    `/speaking/attempt/${finished?.id}`,
  );
});

it('monologue with transcription: notice, transcript, metrics and the transcript package', async () => {
  const speech = fakeSpeech({
    transcriber: { transcript: 'I usually go to the beach because I love the sea.' },
  });
  await open(MONOLOGUE, { speech, transcription: true });
  expect(await screen.findByText(/Transcription is on/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  await screen.findByRole('status', { name: 'Recording' });
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  expect(await screen.findByRole('heading', { name: 'Transcript' })).toBeInTheDocument();
  expect(screen.getByText('I usually go to the beach because I love the sea.')).toBeInTheDocument();
  expect(screen.getByText('Words per minute: 11')).toBeInTheDocument();
  expect(screen.getByText(/Connectors used: .*because/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy package' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy examiner pass (voice)' })).toBeInTheDocument();
});

it('mediation: infographic card without the key, its own times and it stops by itself', async () => {
  const { speech } = await open(MEDIATION);
  expect(screen.getByText('Town Swimming Pool')).toBeInTheDocument();
  expect(screen.getByText(/Your friend Alex, who wants to learn to swim\./)).toBeInTheDocument();
  expect(screen.getByText(/useful for a beginner/)).toBeInTheDocument();
  expect(screen.queryByText(/Not needed: weekend times/)).toBeNull();
  expect(screen.getByRole('timer')).toHaveTextContent('Preparation: 5:00');
  advance(5 * MIN);
  expect(await screen.findByText('Preparation time is over.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  await screen.findByRole('status', { name: 'Recording' });
  expect(screen.getByRole('timer')).toHaveTextContent('Time left: 2:30');
  // The speaking time ends by itself: one tick past 2:30 stops and saves the practice.
  await advanceAndSettle(2.5 * MIN + 1000);
  expect(speech.recorders[0]?.stopped).toBe(true);
  expect(screen.getByRole('heading', { name: 'Practice finished' })).toBeInTheDocument();
});

it('dialogue: card with my role only, the voice pass and optional recording', async () => {
  const { speech, repos } = await open(DIALOGUE, { transcription: true });
  expect(screen.getByText(/A good friend from your English class/)).toBeInTheDocument();
  expect(screen.getByText(/have the party at your house/)).toBeInTheDocument();
  expect(screen.getByText('Decide what food to bring.')).toBeInTheDocument();
  expect(screen.queryByText(/Prefers a picnic/)).toBeNull();
  expect(screen.getByRole('timer')).toHaveTextContent('Preparation: 7:00');
  expect(screen.getByRole('button', { name: 'Copy examiner pass (voice)' })).toBeInTheDocument();
  expect(screen.queryByText(/Transcription is on/)).toBeNull();
  const record = screen.getByRole('checkbox', { name: 'Record while I talk' });
  expect(record).not.toBeChecked();
  expect(screen.getByText(/can take the microphone from claude\.ai/)).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  expect(speech.recorders).toHaveLength(0);
  expect(screen.getByText('Not recording')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  expect(await screen.findByRole('heading', { name: 'Practice finished' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy package' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Copy examiner pass (voice)' })).toBeInTheDocument();
  await screen.findByRole('button', { name: 'Go to marks' });
  expect((await repos.attempts.listRecent('speaking', 1))[0]?.status).toBe('completed');
});

it('dialogue: records when asked', async () => {
  const { speech } = await open(DIALOGUE);
  await userEvent.click(screen.getByRole('checkbox', { name: 'Record while I talk' }));
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  expect(speech.recorders[0]?.started).toBe(true);
  expect(await screen.findByRole('status', { name: 'Recording' })).toBeInTheDocument();
});

it('says when the microphone is denied and goes on without recording', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await open(MONOLOGUE, { speech: fakeSpeech({ recorder: { denyPermission: true } }) });
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  expect(await screen.findByText(/Microphone access was denied/)).toBeInTheDocument();
  expect(screen.getByRole('timer')).toHaveTextContent('Time left: 5:30');
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  expect(await screen.findByRole('heading', { name: 'Practice finished' })).toBeInTheDocument();
  expect(screen.queryByLabelText('Your recording')).toBeNull();
});

it('offers a download when the recording cannot be saved', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const createObjectURL = vi.fn(() => 'blob:recording');
  Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
  const repos = createMemoryRepositories();
  vi.spyOn(repos.recordings, 'save').mockRejectedValue(new Error('quota'));
  await open(MONOLOGUE, { repos });
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  await screen.findByRole('status', { name: 'Recording' });
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  expect(await screen.findByText(/could not be saved on this device/)).toBeInTheDocument();
  const link = screen.getByRole('link', { name: 'Download the recording' });
  expect(link).toHaveAttribute('href', 'blob:recording');
  expect(link).toHaveAttribute('download', `${MONOLOGUE}-recording.webm`);
});

it('hides the copy buttons when the oral rubric is not available yet', async () => {
  rubric.current = { level: 'B1', written: {} };
  await open(DIALOGUE);
  expect(screen.getByText(/speaking rubric is not available yet/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy examiner pass (voice)' })).toBeNull();
});

it('shows that it is transcribing when the speech goes out but nothing is recorded', async () => {
  const speech = fakeSpeech({ recordingSupported: false, transcriber: { transcript: 'hi' } });
  await open(MONOLOGUE, { speech, transcription: true });
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  expect(await screen.findByRole('status', { name: 'Transcribing' })).toBeInTheDocument();
  expect(screen.queryByRole('status', { name: 'Recording' })).toBeNull();
});

it('dialogue without recording on an unsupported browser shows no alert', async () => {
  await open(DIALOGUE, { speech: fakeSpeech({ recordingSupported: false }) });
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  expect(await screen.findByText('Not recording')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).toBeNull();
});

async function finishMonologue() {
  const view = await open(MONOLOGUE);
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
  await screen.findByRole('status', { name: 'Recording' });
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  await screen.findByRole('heading', { name: 'Practice finished' });
  return view;
}

it('end screen: one tap does not delete the recording', async () => {
  const { repos } = await finishMonologue();
  await userEvent.click(screen.getByRole('button', { name: 'Delete recording' }));
  expect(screen.getByText("Delete this recording? This can't be undone.")).toBeInTheDocument();
  expect(screen.getByLabelText('Your recording')).toBeInTheDocument();
  expect(await repos.recordings.listRecent(5)).toHaveLength(1);
});

it('end screen: confirming deletes the recording', async () => {
  const { repos } = await finishMonologue();
  await userEvent.click(screen.getByRole('button', { name: 'Delete recording' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
  await waitFor(() => expect(screen.queryByLabelText('Your recording')).toBeNull());
  expect(screen.queryByRole('button', { name: 'Delete recording' })).toBeNull();
  expect(await repos.recordings.listRecent(5)).toHaveLength(0);
});

it('end screen: cancelling keeps the recording', async () => {
  const { repos } = await finishMonologue();
  await userEvent.click(screen.getByRole('button', { name: 'Delete recording' }));
  await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));
  expect(screen.getByLabelText('Your recording')).toBeInTheDocument();
  expect(await repos.recordings.listRecent(5)).toHaveLength(1);
});

const CAPTURE = 'How to use the microphone';

async function startWith(choice?: string) {
  if (choice) await userEvent.click(screen.getByRole('radio', { name: choice }));
  await userEvent.click(screen.getByRole('button', { name: 'Skip preparation' }));
  await userEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
}

it('capture choice: shown with transcription on, "Both" by default outside Android, with the hint', async () => {
  await open(MONOLOGUE, { transcription: true });
  const group = await screen.findByRole('radiogroup', { name: CAPTURE });
  expect(group).toHaveAccessibleDescription(
    "On some phones (for example Android) the microphone can't record and transcribe at the same time.",
  );
  expect(screen.getByRole('radio', { name: 'Record me' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'Transcribe me' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'Both (if this browser allows it)' })).toBeChecked();
  expect(
    screen.getByText(
      "On some phones (for example Android) the microphone can't record and transcribe at the same time.",
    ),
  ).toBeInTheDocument();
});

it('capture choice: "Record me" by default on Android', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36',
  );
  await open(MEDIATION, { transcription: true });
  expect(await screen.findByRole('radio', { name: 'Record me' })).toBeChecked();
  expect(screen.queryByText(/Transcription is on/)).toBeNull();
});

it('capture choice: not shown with transcription off, unsupported, or in the dialogue', async () => {
  await open(MONOLOGUE);
  expect(screen.queryByRole('radiogroup', { name: CAPTURE })).toBeNull();
  cleanup();
  await open(MONOLOGUE, {
    transcription: true,
    speech: fakeSpeech({ transcriptionSupported: false }),
  });
  expect(screen.queryByRole('radiogroup', { name: CAPTURE })).toBeNull();
  cleanup();
  await open(DIALOGUE, { transcription: true });
  expect(screen.queryByRole('radiogroup', { name: CAPTURE })).toBeNull();
});

it('capture choice: "Transcribe me" never opens the recorder and keeps transcript and metrics', async () => {
  const speech = fakeSpeech({
    transcriber: { transcript: 'I usually go to the beach because I love the sea.' },
  });
  const { repos } = await open(MONOLOGUE, { speech, transcription: true });
  await screen.findByRole('radiogroup', { name: CAPTURE });
  await startWith('Transcribe me');
  expect(await screen.findByRole('status', { name: 'Transcribing' })).toBeInTheDocument();
  expect(speech.recorders).toHaveLength(0);
  expect(speech.transcribers[0]?.started).toBe(true);
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  expect(await screen.findByRole('heading', { name: 'Transcript' })).toBeInTheDocument();
  expect(screen.getByText(/^Words per minute:/)).toBeInTheDocument();
  expect(screen.queryByText(/Long pauses/)).toBeNull();
  expect(screen.queryByLabelText('Your recording')).toBeNull();
  expect(screen.getByRole('button', { name: 'Copy package' })).toBeInTheDocument();
  expect((await repos.settings.get()).speakingCapture).toBe('transcribe');
});

it('capture choice: "Record me" never starts the transcription and is remembered', async () => {
  const speech = fakeSpeech({ transcriber: { transcript: 'secret' } });
  const { repos } = await open(MONOLOGUE, { speech, transcription: true });
  await screen.findByRole('radiogroup', { name: CAPTURE });
  await startWith('Record me');
  expect(await screen.findByRole('status', { name: 'Recording' })).toBeInTheDocument();
  expect(speech.transcribers).toHaveLength(0);
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  await screen.findByRole('heading', { name: 'Practice finished' });
  expect(screen.queryByRole('heading', { name: 'Transcript' })).toBeNull();
  expect(await repos.settings.get()).toMatchObject({ speakingCapture: 'record' });
});

it('capture choice: the last choice on this device is selected next time', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ speakingCapture: 'transcribe' });
  await open(MONOLOGUE, { repos, transcription: true });
  expect(await screen.findByRole('radio', { name: 'Transcribe me' })).toBeChecked();
});

it('end screen: says the transcription clashed with the recording', async () => {
  const speech = fakeSpeech({ transcriber: { errorCode: 'audio-capture' } });
  await open(MONOLOGUE, { speech, transcription: true });
  await startWith();
  await screen.findByRole('status', { name: 'Recording' });
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  await screen.findByRole('heading', { name: 'Practice finished' });
  expect(
    screen.getByText(
      "The transcription isn't available on this device while recording. Next time, choose «Transcribe me».",
    ),
  ).toBeInTheDocument();
});

it('end screen: says the transcription failed for other reasons', async () => {
  const speech = fakeSpeech({ transcriber: { errorCode: 'network' } });
  await open(MONOLOGUE, { speech, transcription: true });
  await startWith('Transcribe me');
  expect(await screen.findByText('The transcription failed this time.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: "I've finished" }));
  await screen.findByRole('heading', { name: 'Practice finished' });
  expect(screen.getByText('The transcription failed this time.')).toBeInTheDocument();
  expect(screen.queryByText(/while recording/)).toBeNull();
});
