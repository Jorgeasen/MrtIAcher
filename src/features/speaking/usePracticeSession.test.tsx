import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '../../app/settings/SettingsProvider';
import { ContentProvider } from '../../content/ContentProvider';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import type { Repositories } from '../../data/repositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { RecorderError } from '../../speech/recorder';
import { SpeechProvider } from '../../speech/SpeechProvider';
import { fakeSpeech, type FakeSpeech } from '../../test/fakes/speech';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { newSpeakingTaskAttempt } from './speakingHelpers';
import { usePracticeSession } from './usePracticeSession';
import { lookupOf } from '../../test/taskLookup';

const catalog = createContentCatalog(speakingFixtureFiles);
const fixtureTasks = lookupOf(speakingFixtureFiles);
const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
const DIALOGUE = 'b1-speaking-oral-dialogue-0001';
const MEDIATION = 'b1-mediation-oral-mediation-0001';
const T0 = new Date('2026-12-02T10:00:00Z').getTime();
const MIN = 60_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function flush() {
  await act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

async function setup(
  taskId: string,
  {
    speech = fakeSpeech(),
    repos = createMemoryRepositories(),
    transcription = false,
  }: { speech?: FakeSpeech; repos?: Repositories; transcription?: boolean } = {},
) {
  if (transcription) await repos.settings.update({ transcription: true });
  const task = fixtureTasks.getSpeaking(taskId);
  if (!task) throw new Error(taskId);
  const attempt = newSpeakingTaskAttempt(task, T0);
  await repos.attempts.save(attempt);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>
      <ContentProvider catalog={catalog}>
        <SettingsProvider>
          <SpeechProvider services={speech}>{children}</SpeechProvider>
        </SettingsProvider>
      </ContentProvider>
    </RepositoryProvider>
  );
  const hook = renderHook(() => usePracticeSession(attempt), { wrapper });
  await flush(); // settings loaded
  return { ...hook, repos, speech, attempt };
}

function pendingAttempt(taskId: string, recordingId: string, phonological?: 8): Attempt {
  return {
    id: crypto.randomUUID(),
    mode: 'task',
    level: 'B1',
    activity: 'speaking',
    status: 'completed',
    startedAt: T0 - 10 * MIN,
    finishedAt: T0 - 5 * MIN,
    tasks: [
      {
        taskId,
        answers: {},
        plays: 0,
        recordingId,
        grading: {
          status: phonological ? 'graded' : 'pending',
          marks: phonological ? { 'phonological-control': phonological } : {},
        },
      },
    ],
  };
}

describe('usePracticeSession', () => {
  it('prepares for prepMinutes and skipping ends the preparation', async () => {
    const { result, speech } = await setup(MONOLOGUE);
    expect(result.current.phase).toBe('prep');
    expect(result.current.prepRemainingMs).toBe(8 * MIN);
    expect(result.current.speakRemainingMs).toBe(5.5 * MIN);
    advance(MIN);
    expect(result.current.prepRemainingMs).toBe(7 * MIN);
    act(() => result.current.skipPrep());
    expect(result.current.prepRemainingMs).toBe(0);
    expect(result.current.phase).toBe('prep');
    expect(speech.recorders).toHaveLength(0);
  });

  it('protects the recording of the speaking step in progress of the open mock exam', async () => {
    const repos = createMemoryRepositories();
    await repos.mockExams.save({
      id: 'm1',
      level: 'B1',
      startedAt: T0 - 60 * MIN,
      status: 'oral',
      current: 3,
      steps: [
        { activity: 'reading', absent: true },
        { activity: 'listening', absent: true },
        { activity: 'writing', absent: true },
        { activity: 'speaking', attemptId: 'mock-speaking' },
      ],
    });
    await repos.attempts.save({
      ...pendingAttempt(MONOLOGUE, 'mock-rec'),
      id: 'mock-speaking',
      status: 'in-progress',
      finishedAt: undefined,
      mockExamId: 'm1',
    });
    const save = vi.spyOn(repos.recordings, 'save');
    const { result } = await setup(MONOLOGUE, { repos });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[1]).toContain('mock-rec');
  });

  it('uses the mediation times', async () => {
    const { result } = await setup(MEDIATION);
    expect(result.current.prepRemainingMs).toBe(5 * MIN);
    expect(result.current.speakRemainingMs).toBe(2.5 * MIN);
  });

  it('opens the recorder only on startSpeaking and stops by itself when the time is up', async () => {
    const repos = createMemoryRepositories();
    await repos.attempts.save(pendingAttempt(MONOLOGUE, 'old-pending'));
    await repos.attempts.save(pendingAttempt(DIALOGUE, 'old-assessed', 8));
    const save = vi.spyOn(repos.recordings, 'save');
    const { result, speech, attempt } = await setup(MONOLOGUE, { repos });
    advance(8 * MIN);
    expect(result.current.prepRemainingMs).toBe(0);
    expect(speech.recorders).toHaveLength(0);

    act(() => result.current.setNotes('beach, family'));
    act(() => result.current.startSpeaking());
    expect(speech.recorders).toHaveLength(1);
    expect(speech.recorders[0]?.started).toBe(true);
    await flush();
    expect(result.current.phase).toBe('speaking');
    expect(result.current.recordingState).toBe('recording');
    expect(result.current.transcriptState).toBe('off');
    expect(speech.transcribers).toHaveLength(0);
    advance(5 * MIN);
    expect(result.current.speakRemainingMs).toBe(0.5 * MIN);

    advance(0.5 * MIN + 1000);
    await flush();
    expect(speech.recorders[0]?.stopped).toBe(true);
    expect(result.current.phase).toBe('done');
    expect(result.current.recordingState).toBe('saved');

    expect(save).toHaveBeenCalledTimes(1);
    const [rec, protectedIds] = save.mock.calls[0] ?? [];
    // The current attempt is linked to its recording before the recording is saved, so it counts.
    expect(protectedIds).toEqual(expect.arrayContaining(['old-pending', rec?.id]));
    expect(protectedIds).not.toContain('old-assessed');
    expect(rec).toMatchObject({ attemptId: attempt.id, durationMs: 60_000 });

    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.status).toBe('completed');
    expect(stored?.tasks[0]).toMatchObject({
      recordingId: rec?.id,
      notes: 'beach, family',
      grading: { status: 'pending', marks: {} },
      metrics: { words: 0, durationMs: 60_000, longPauses: 0 },
    });
    expect(stored?.tasks[0]?.transcript).toBeUndefined();
    expect(result.current.finished?.id).toBe(attempt.id);
    expect(await repos.recordings.get(rec?.id ?? '')).toBeDefined();
  });

  it('stops on request and keeps the transcript and its metrics', async () => {
    const speech = fakeSpeech({
      transcriber: { transcript: 'I go to the beach, however I also like the mountains.' },
    });
    const { result, repos, attempt } = await setup(MONOLOGUE, { speech, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    expect(result.current.transcriptState).toBe('on');
    expect(speech.transcribers[0]?.started).toBe(true);
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(speech.transcribers[0]?.stopped).toBe(true);
    expect(result.current.phase).toBe('done');
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.tasks[0]?.transcript).toBe(
      'I go to the beach, however I also like the mountains.',
    );
    expect(stored?.tasks[0]?.metrics?.words).toBe(11);
    expect(stored?.tasks[0]?.metrics?.connectorsUsed).toContain('however');
    expect(result.current.transcript).toBe(stored?.tasks[0]?.transcript);
  });

  it('goes on without a recording when the microphone is denied', async () => {
    const speech = fakeSpeech({ recorder: { denyPermission: true } });
    const repos = createMemoryRepositories();
    const save = vi.spyOn(repos.recordings, 'save');
    const { result, attempt } = await setup(MONOLOGUE, { speech, repos, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    expect(result.current.recordingState).toBe('denied');
    expect(result.current.transcriptState).toBe('unavailable');
    expect(result.current.phase).toBe('speaking');
    advance(MIN);
    expect(result.current.speakRemainingMs).toBe(4.5 * MIN);
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(result.current.phase).toBe('done');
    expect(result.current.recordingState).toBe('denied');
    expect(save).not.toHaveBeenCalled();
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.status).toBe('completed');
    expect(stored?.tasks[0]?.recordingId).toBeUndefined();
  });

  it('says when the browser cannot record and does not try', async () => {
    const speech = fakeSpeech({ recordingSupported: false });
    const { result } = await setup(MEDIATION, { speech });
    expect(result.current.recordingState).toBe('idle');
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    expect(speech.recorders).toHaveLength(0);
    expect(result.current.phase).toBe('speaking');
    expect(result.current.recordingState).toBe('unsupported');
  });

  it('leaves "stopping" and shows the failure when the recorder cannot stop', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const speech = fakeSpeech();
    const { result, repos, attempt } = await setup(MONOLOGUE, { speech });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    const recorder = speech.recorders[0];
    if (!recorder) throw new Error('no recorder');
    recorder.stop = () => Promise.reject(new RecorderError('failed'));
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(result.current.stopping).toBe(false);
    expect(result.current.phase).toBe('done');
    expect(result.current.recordingState).toBe('failed');
    expect((await repos.attempts.get(attempt.id))?.status).toBe('completed');
  });

  it('stays idle on an unsupported browser when recording is not requested', async () => {
    const speech = fakeSpeech({ recordingSupported: false });
    const { result } = await setup(DIALOGUE, { speech });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking({ record: false }));
    await flush();
    expect(result.current.recordingState).toBe('idle');
  });

  it('offers a download when the recording cannot be saved', async () => {
    const createObjectURL = vi.fn(() => 'blob:recording');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const repos = createMemoryRepositories();
    vi.spyOn(repos.recordings, 'save').mockRejectedValue(new Error('QuotaExceededError'));
    const { result, attempt, unmount } = await setup(MONOLOGUE, { repos });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(result.current.recordingState).toBe('save-failed');
    expect(result.current.downloadUrl).toBe('blob:recording');
    expect(result.current.recording?.mimeType).toBe('audio/webm;codecs=opus');
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.status).toBe('completed');
    expect(stored?.tasks[0]?.recordingId).toBeUndefined();
    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:recording');
  });

  it('marks the transcript unavailable on a recognition error and keeps recording', async () => {
    const speech = fakeSpeech({ transcriber: { errorCode: 'audio-capture', transcript: 'lost' } });
    const { result, repos, attempt } = await setup(MONOLOGUE, { speech, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    expect(result.current.transcriptState).toBe('unavailable');
    expect(result.current.recordingState).toBe('recording');
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(result.current.recordingState).toBe('saved');
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.tasks[0]?.transcript).toBeUndefined();
    expect(stored?.tasks[0]?.recordingId).toBeDefined();
  });

  it('marks the transcript unavailable when recognition fails later on', async () => {
    const speech = fakeSpeech({ transcriber: { transcript: 'half' } });
    const { result } = await setup(MEDIATION, { speech, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    act(() => speech.transcribers[0]?.fail('restart-loop'));
    expect(result.current.transcriptState).toBe('unavailable');
    expect(result.current.recordingState).toBe('recording');
  });

  it('transcribe only: never opens the recorder and still keeps the transcript and metrics', async () => {
    const speech = fakeSpeech({
      transcriber: { transcript: 'I go to the beach, however I also like the mountains.' },
    });
    const repos = createMemoryRepositories();
    const save = vi.spyOn(repos.recordings, 'save');
    const { result, attempt } = await setup(MONOLOGUE, { speech, repos, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking({ record: false }));
    await flush();
    expect(speech.recorders).toHaveLength(0);
    expect(speech.transcribers[0]?.started).toBe(true);
    expect(result.current.recordingState).toBe('idle');
    expect(result.current.transcriptState).toBe('on');
    advance(MIN);
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(save).not.toHaveBeenCalled();
    expect(result.current.recording).toBeUndefined();
    expect(result.current.transcriptProblem).toBeUndefined();
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.status).toBe('completed');
    expect(stored?.tasks[0]?.recordingId).toBeUndefined();
    expect(stored?.tasks[0]?.transcript).toBe(
      'I go to the beach, however I also like the mountains.',
    );
    expect(stored?.tasks[0]?.metrics?.words).toBe(11);
    expect(stored?.tasks[0]?.metrics?.wordsPerMinute).toBe(11);
    expect(stored?.tasks[0]?.metrics).not.toHaveProperty('longPauses');
    expect(result.current.metrics?.connectorsUsed).toContain('however');
  });

  it('record only: never starts the transcription even with the setting on', async () => {
    const speech = fakeSpeech({ transcriber: { transcript: 'secret' } });
    const { result, repos, attempt } = await setup(MONOLOGUE, { speech, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking({ transcribe: false }));
    await flush();
    expect(speech.recorders[0]?.started).toBe(true);
    expect(speech.transcribers).toHaveLength(0);
    expect(result.current.transcriptState).toBe('off');
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(result.current.transcriptProblem).toBeUndefined();
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.tasks[0]?.recordingId).toBeDefined();
    expect(stored?.tasks[0]?.transcript).toBeUndefined();
  });

  it('ignores a recognition error that arrives after the practice was stopped', async () => {
    const speech = fakeSpeech({ transcriber: { transcript: 'I like the sea.' } });
    const { result } = await setup(MONOLOGUE, { speech, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    await act(() => result.current.stopSpeaking());
    await flush();
    act(() => speech.transcribers[0]?.fail('aborted'));
    expect(result.current.transcriptProblem).toBeUndefined();
    expect(result.current.transcriptState).toBe('on');
    expect(result.current.transcript).toBe('I like the sea.');
  });

  it('calls a transcription that fails while recording a clash with the recorder', async () => {
    const speech = fakeSpeech({ transcriber: { errorCode: 'audio-capture' } });
    const { result } = await setup(MONOLOGUE, { speech, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    expect(result.current.transcriptProblem).toBe('clash');
  });

  it('calls a network error, or a failure with nothing recording, a plain failure', async () => {
    const network = fakeSpeech({ transcriber: { errorCode: 'network' } });
    const first = await setup(MONOLOGUE, { speech: network, transcription: true });
    act(() => first.result.current.skipPrep());
    act(() => first.result.current.startSpeaking());
    await flush();
    expect(first.result.current.transcriptProblem).toBe('failed');
    first.unmount();

    const alone = fakeSpeech({ transcriber: { errorCode: 'audio-capture' } });
    const second = await setup(MONOLOGUE, { speech: alone, transcription: true });
    act(() => second.result.current.skipPrep());
    act(() => second.result.current.startSpeaking({ record: false }));
    await flush();
    expect(second.result.current.transcriptState).toBe('unavailable');
    expect(second.result.current.transcriptProblem).toBe('failed');
  });

  it('calls an unsupported transcription a plain failure', async () => {
    const speech = fakeSpeech({ transcriptionSupported: false });
    const { result } = await setup(MONOLOGUE, { speech, transcription: true });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    expect(result.current.transcriptState).toBe('unavailable');
    expect(result.current.transcriptProblem).toBe('failed');
  });

  it('saves the recording and releases the microphone when the screen closes mid-recording', async () => {
    const speech = fakeSpeech({ transcriber: { transcript: 'hello there' } });
    const { result, repos, attempt, unmount } = await setup(MONOLOGUE, {
      speech,
      transcription: true,
    });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    unmount();
    await flush();
    expect(speech.recorders[0]?.stopped).toBe(true);
    expect(speech.transcribers[0]?.stopped).toBe(true);
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.status).toBe('completed');
    const id = stored?.tasks[0]?.recordingId;
    expect(id).toBeDefined();
    expect(await repos.recordings.get(id ?? '')).toBeDefined();
  });

  it('downloads the recording at once when the screen closed and it cannot be saved', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout'] });
    const createObjectURL = vi.fn(() => 'blob:lost');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
    const repos = createMemoryRepositories();
    vi.spyOn(repos.recordings, 'save').mockRejectedValue(new Error('QuotaExceededError'));
    const { result, unmount } = await setup(MONOLOGUE, { repos });
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    unmount();
    await flush();
    expect(clicked).toHaveLength(1);
    expect(clicked[0]?.href).toBe('blob:lost');
    expect(clicked[0]?.download).toBe(`${MONOLOGUE}-recording.webm`);
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:lost');
  });

  it('links the recording to the attempt even when completing the attempt fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const repos = createMemoryRepositories();
    const { result, attempt } = await setup(MONOLOGUE, { repos });
    const original = repos.attempts.save.bind(repos.attempts);
    vi.spyOn(repos.attempts, 'save').mockImplementation((a) =>
      a.status === 'completed' ? Promise.reject(new Error('disk')) : original(a),
    );
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    await act(() => result.current.stopSpeaking());
    await flush();
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.status).toBe('in-progress');
    const id = stored?.tasks[0]?.recordingId;
    expect(id).toBeDefined();
    expect(await repos.recordings.get(id ?? '')).toBeDefined();
  });

  it('asks before the tab is closed while recording', async () => {
    const { result } = await setup(MONOLOGUE);
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    expect(leave()).toBe(true);
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(leave()).toBe(false);
  });

  it('keeps the notes written during the preparation when the screen closes', async () => {
    const { result, repos, attempt, unmount } = await setup(MONOLOGUE);
    act(() => result.current.setNotes('ideas'));
    unmount();
    await flush();
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.status).toBe('in-progress');
    expect(stored?.tasks[0]?.notes).toBe('ideas');
  });

  it('dialogue: records only when asked and never transcribes', async () => {
    const { result, speech, repos, attempt } = await setup(DIALOGUE, { transcription: true });
    expect(result.current.prepRemainingMs).toBe(7 * MIN);
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking({ record: false }));
    await flush();
    expect(speech.recorders).toHaveLength(0);
    expect(speech.transcribers).toHaveLength(0);
    expect(result.current.recordingState).toBe('idle');
    expect(result.current.transcriptState).toBe('off');
    await act(() => result.current.stopSpeaking());
    await flush();
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.status).toBe('completed');
    expect(stored?.tasks[0]?.metrics).toBeUndefined();
  });

  it('dialogue: records while the learner talks to claude.ai when asked', async () => {
    const { result, speech, repos, attempt } = await setup(DIALOGUE);
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking({ record: true }));
    await flush();
    expect(result.current.recordingState).toBe('recording');
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(speech.recorders[0]?.stopped).toBe(true);
    const stored = await repos.attempts.get(attempt.id);
    expect(stored?.tasks[0]?.recordingId).toBeDefined();
  });

  it('lets the attempt be saved again when completing it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const repos = createMemoryRepositories();
    const { result, attempt } = await setup(MONOLOGUE, { repos });
    const original = repos.attempts.save.bind(repos.attempts);
    let failCompletion = true;
    vi.spyOn(repos.attempts, 'save').mockImplementation((a) =>
      a.status === 'completed' && failCompletion ? Promise.reject(new Error('disk')) : original(a),
    );
    act(() => result.current.skipPrep());
    act(() => result.current.startSpeaking());
    await flush();
    await act(() => result.current.stopSpeaking());
    await flush();
    expect(result.current.phase).toBe('done');
    expect(result.current.saveFailed).toBe(true);
    expect(result.current.finished).toBeUndefined();
    failCompletion = false;
    act(() => result.current.retrySave());
    await flush();
    expect(result.current.saveFailed).toBe(false);
    expect(result.current.finished?.id).toBe(attempt.id);
    expect((await repos.attempts.get(attempt.id))?.status).toBe('completed');
  });
});
