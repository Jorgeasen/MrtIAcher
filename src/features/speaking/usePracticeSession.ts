import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { getConnectors, getOwnConnectors } from '../../content/connectors';
import { useContent } from '../../content/ContentProvider';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { computeSpeakingMetrics, type SpeakingMetrics } from '../../domain/speakingMetrics';
import { RecorderError, type Recorder, type RecordingResult } from '../../speech/recorder';
import { useSpeech } from '../../speech/SpeechProvider';
import type { Transcriber } from '../../speech/transcriber';
import {
  completeSpeaking,
  protectedRecordingIds,
  recordingFileName,
  speakingSectionPrepMinutes,
  oralRef,
  speakingTaskSpec,
} from './speakingHelpers';

export type PracticePhase = 'prep' | 'speaking' | 'done';
/** `failed`: the microphone opened with an error other than a denial (no device, recorder error). */
export type RecordingState =
  'idle' | 'recording' | 'saved' | 'unsupported' | 'denied' | 'failed' | 'save-failed';
export type TranscriptState = 'off' | 'on' | 'unavailable';
/**
 * Why a requested transcription is unavailable: `clash` when it failed while the recorder held the
 * microphone (some phones cannot do both), `failed` for anything else (no support, network…).
 */
export type TranscriptProblem = 'clash' | 'failed';

/** Recognition errors that have nothing to do with sharing the microphone with the recorder. */
const NOT_A_CLASH = new Set([
  'network',
  'not-supported',
  'language-not-supported',
  'service-not-allowed',
  'bad-grammar',
]);

const MINUTE_MS = 60_000;
const TICK_MS = 1000;
/** Completed attempts read to find the recordings that must not be trimmed. */
const PROTECTED_LOOKBACK = 500;

function startErrorState(error: unknown): RecordingState {
  if (!(error instanceof RecorderError)) return 'failed';
  if (error.code === 'not-allowed') return 'denied';
  if (error.code === 'not-supported') return 'unsupported';
  if (error.code === 'cancelled') return 'idle';
  return 'failed';
}

/** Time before the URL of an automatic download is revoked (the browser must start it first). */
const DOWNLOAD_REVOKE_MS = 10_000;

/** Starts a download of the recording right away (no screen is left to offer a link). */
function downloadNow(result: RecordingResult, fileName: string) {
  const url = objectUrl(result);
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_REVOKE_MS);
}

function objectUrl(result: RecordingResult): string | undefined {
  if (typeof URL.createObjectURL !== 'function') return undefined;
  return URL.createObjectURL(new Blob([result.data], { type: result.mimeType }));
}

export interface PracticeSessionOptions {
  /**
   * Full oral section: the shared preparation of the speaking activity, then one conversation (in
   * claude.ai) with no end of its own and no transcription; the single recording is linked to
   * every task of the attempt.
   */
  section?: boolean;
}

/**
 * One solo speaking practice (or a full section, see PracticeSessionOptions): preparation clock with notes, then a speaking countdown that records
 * the learner and/or transcribes them (transcription only when the setting is on and the learner's
 * capture choice allows it; see `startSpeaking`). The microphone opens only in
 * `startSpeaking`, which must be called from the tap on "Start speaking". The speaking time ends
 * by itself at `speakingMinutesMax`. Stopping saves the recording (or offers a download when it
 * cannot be saved) and completes the attempt with pending grading. If the screen closes while
 * speaking, the microphone is released and what was recorded is still saved.
 */
export function usePracticeSession(attempt: Attempt, options: PracticeSessionOptions = {}) {
  const section = options.section ?? false;
  const content = useContent();
  const { attempts, recordings, mockExams } = useRepositories();
  const { settings } = useSettings();
  const speech = useSpeech();

  const entry = attempt.tasks[0];
  // Slot and type come from the index: the page has loaded the task body already.
  const task = entry ? oralRef(content, entry.taskId) : undefined;
  const spec = task ? speakingTaskSpec(attempt.level, task) : undefined;
  const prepMs =
    (section ? speakingSectionPrepMinutes(attempt.level) : (spec?.prepMinutes ?? 0)) * MINUTE_MS;
  // A section has no end of its own: the learner says when the conversation is over.
  const speakMs = section ? undefined : (spec?.speakingMinutesMax ?? 0) * MINUTE_MS;
  // A conversation with Claude: no transcript (it would hold one side only) and no metrics.
  const isConversation = section || task?.type === 'oral-dialogue';

  const [phase, setPhase] = useState<PracticePhase>('prep');
  const [now, setNow] = useState(() => Date.now());
  const [prepEndsAt, setPrepEndsAt] = useState(() => Date.now() + prepMs);
  const [speakEndsAt, setSpeakEndsAt] = useState<number | undefined>();
  const [notes, setNotesState] = useState(entry?.notes ?? '');
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [transcriptState, setTranscriptState] = useState<TranscriptState>('off');
  const [transcriptProblem, setTranscriptProblem] = useState<TranscriptProblem | undefined>();
  const [stopping, setStopping] = useState(false);
  const [recording, setRecording] = useState<RecordingResult | undefined>();
  const [recordingId, setRecordingId] = useState<string | undefined>();
  const [downloadUrl, setDownloadUrl] = useState<string | undefined>();
  const [transcript, setTranscript] = useState<string | undefined>();
  const [metrics, setMetrics] = useState<SpeakingMetrics | undefined>();
  const [finished, setFinished] = useState<Attempt | undefined>();
  const [saveFailed, setSaveFailed] = useState(false);

  const phaseRef = useRef<PracticePhase>('prep');
  const stoppingRef = useRef(false);
  const speakStartedAt = useRef(0);
  const speakEndsAtRef = useRef<number | undefined>(undefined);
  const recorderRef = useRef<Recorder | undefined>(undefined);
  const transcriberRef = useRef<Transcriber | undefined>(undefined);
  const transcriptFailed = useRef(false);
  const notesRef = useRef(entry?.notes ?? '');
  const notesDirty = useRef(false);
  const pendingDone = useRef<Attempt | undefined>(undefined);
  const downloadRef = useRef<string | undefined>(undefined);
  const mounted = useRef(true);

  const saveDone = useCallback(
    async (done: Attempt) => {
      try {
        await attempts.save(done);
        pendingDone.current = undefined;
        setSaveFailed(false);
        setFinished(done);
      } catch (error) {
        console.error('Could not save the speaking attempt', error);
        pendingDone.current = done;
        setSaveFailed(true);
      }
    },
    [attempts],
  );

  /**
   * Links the recording to the attempt first (so a saved recording is never left unlinked and its
   * id is protected from the trim), then saves it. On failure the audio is offered for download;
   * if the screen has already closed, the download starts at once.
   */
  const saveRecording = useCallback(
    async (result: RecordingResult): Promise<string | undefined> => {
      const id = crypto.randomUUID();
      try {
        const linked: Attempt = {
          ...attempt,
          tasks: attempt.tasks.map((t, i) =>
            i === 0
              ? { ...t, recordingId: id, notes: notesRef.current }
              : { ...t, recordingId: id },
          ),
        };
        await attempts.save(linked).catch((error: unknown) => {
          // Not fatal: the recording is still saved and the completed attempt links it.
          console.error('Could not link the recording to the attempt', error);
        });
        // In progress: the loose speaking attempt and the open mock exam's speaking step.
        const [recent, current, inMock] = await Promise.all([
          attempts.listRecent('speaking', PROTECTED_LOOKBACK),
          attempts.getInProgress('speaking'),
          mockExams
            .getOpen()
            .then((open) => open && attempts.getInProgressForMock(open.id, 'speaking')),
        ]);
        const open = [current, inMock].filter((a): a is Attempt => a !== undefined);
        await recordings.save(
          {
            id,
            attemptId: attempt.id,
            createdAt: Date.now(),
            mimeType: result.mimeType,
            durationMs: result.durationMs,
            data: result.data,
          },
          protectedRecordingIds([...recent, ...open], content),
        );
        setRecordingState('saved');
        return id;
      } catch (error) {
        console.error('Could not save the recording', error);
        const fileName = entry ? recordingFileName(entry.taskId, result.mimeType) : 'recording';
        if (!mounted.current) {
          downloadNow(result, fileName);
          return undefined;
        }
        const url = objectUrl(result);
        downloadRef.current = url;
        setDownloadUrl(url);
        setRecordingState('save-failed');
        return undefined;
      }
    },
    [attempts, recordings, mockExams, attempt, content, entry],
  );

  const stopSpeaking = useCallback(async (): Promise<void> => {
    if (phaseRef.current !== 'speaking' || stoppingRef.current) return;
    stoppingRef.current = true;
    setStopping(true);
    const endedAt = Date.now();
    const recorder = recorderRef.current;
    const transcriber = transcriberRef.current;
    recorderRef.current = undefined;
    transcriberRef.current = undefined;
    // Both at once, so the microphone is released as soon as possible.
    const [result, text] = await Promise.all([
      recorder?.stop().catch((error: unknown) => {
        // A cancelled start already set its own state; any other failure loses the audio.
        if (!(error instanceof RecorderError && error.code === 'cancelled')) {
          console.error('Could not stop the recording', error);
          setRecordingState('failed');
        }
        return undefined;
      }),
      transcriber?.stop().catch(() => undefined),
    ]);
    const heard = text !== undefined && !transcriptFailed.current && text.trim() !== '';
    const kept = heard ? text : undefined;
    const durationMs = result?.durationMs ?? Math.max(0, endedAt - speakStartedAt.current);
    const measured =
      !isConversation && (result !== undefined || kept !== undefined)
        ? computeSpeakingMetrics({
            transcript: kept,
            durationMs,
            // No recording, no silences: long pauses are left out rather than counted as zero.
            silences: result?.silences,
            // Credit B1 connectors at B2 too, but only suggest the level's own ones as missing.
            connectors: getConnectors(attempt.level),
            suggest: getOwnConnectors(attempt.level),
          })
        : undefined;
    if (result) setRecording(result);
    setTranscript(kept);
    setMetrics(measured);
    const savedId = result ? await saveRecording(result) : undefined;
    setRecordingId(savedId);
    const done = completeSpeaking(attempt, Date.now(), {
      recordingId: savedId,
      transcript: kept,
      metrics: measured,
      notes: notesRef.current,
    });
    notesDirty.current = false;
    await saveDone(done);
    phaseRef.current = 'done';
    setPhase('done');
    setStopping(false);
  }, [attempt, isConversation, saveDone, saveRecording]);

  const stopRef = useRef(stopSpeaking);
  useEffect(() => {
    stopRef.current = stopSpeaking;
  }, [stopSpeaking]);

  // Clock: one tick per second until the practice is over; the speaking time ends by itself.
  useEffect(() => {
    if (phase === 'done') return;
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      const endsAt = speakEndsAtRef.current;
      if (phaseRef.current === 'speaking' && endsAt !== undefined && current >= endsAt) {
        void stopRef.current();
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, [phase]);

  // Closing or reloading the tab mid-recording would lose the audio: the browser asks first.
  const unsaved = (phase === 'speaking' && recordingState === 'recording') || stopping;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  // Closing the screen: release the microphone and keep what was recorded, or keep the notes.
  useEffect(() => {
    mounted.current = true; // StrictMode runs this effect twice
    return () => {
      mounted.current = false;
      if (phaseRef.current === 'speaking') {
        void stopRef.current();
      } else if (phaseRef.current === 'prep' && notesDirty.current) {
        notesDirty.current = false;
        const current = attempt.tasks.map((t, i) =>
          i === 0 ? { ...t, notes: notesRef.current } : t,
        );
        void attempts.save({ ...attempt, tasks: current }).catch((error: unknown) => {
          console.error('Could not save the notes', error);
        });
      }
      if (downloadRef.current) URL.revokeObjectURL(downloadRef.current);
    };
    // Runs once on unmount; the refs hold the latest values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setNotes(text: string) {
    notesRef.current = text;
    notesDirty.current = true;
    setNotesState(text);
  }

  function skipPrep() {
    if (phaseRef.current !== 'prep') return;
    const current = Date.now();
    setPrepEndsAt(current);
    setNow(current);
  }

  /**
   * Call it from the tap on "Start speaking": the microphone opens here and only here. `record:
   * false` never opens the recorder; `transcribe: false` never starts the transcription (no audio
   * leaves the device), whatever the setting says.
   */
  function startSpeaking(options: { record?: boolean; transcribe?: boolean } = {}) {
    if (phaseRef.current !== 'prep') return;
    const record = options.record ?? true;
    const transcribe = options.transcribe ?? true;
    phaseRef.current = 'speaking';
    const startedAt = Date.now();
    speakStartedAt.current = startedAt;
    const endsAt = speakMs === undefined ? undefined : startedAt + speakMs;
    speakEndsAtRef.current = endsAt;
    setPhase('speaking');
    setNow(startedAt);
    setPrepEndsAt((ends) => Math.min(ends, startedAt));
    setSpeakEndsAt(endsAt);

    let opened: Promise<RecordingState>;
    if (!record) {
      opened = Promise.resolve('idle');
    } else if (!speech.recordingSupported) {
      setRecordingState('unsupported');
      opened = Promise.resolve('unsupported');
    } else {
      const recorder = speech.createRecorder();
      recorderRef.current = recorder;
      opened = recorder.start().then(
        () => {
          if (!stoppingRef.current) setRecordingState('recording');
          return 'recording' as const;
        },
        (error: unknown) => {
          if (recorderRef.current === recorder) recorderRef.current = undefined;
          const state = startErrorState(error);
          if (state !== 'idle') console.error('Could not start recording', error);
          setRecordingState(state);
          return state;
        },
      );
    }

    // Transcription (audio leaves the device) only when the setting is on; never for the dialogue,
    // whose transcript would hold one side of the conversation. The recorder gets the microphone
    // first: if they clash, the recording wins and the transcript is marked unavailable.
    if (!transcribe || !settings.transcription || isConversation) return;
    if (!speech.transcriptionSupported) {
      setTranscriptState('unavailable');
      setTranscriptProblem('failed');
      return;
    }
    setTranscriptState('on');
    void opened.then((state) => {
      if (stoppingRef.current || phaseRef.current !== 'speaking') return;
      if (state === 'denied' || state === 'failed') {
        setTranscriptState('unavailable');
        setTranscriptProblem('failed');
        return;
      }
      const transcriber = speech.createTranscriber();
      transcriberRef.current = transcriber;
      void transcriber.start((code) => {
        // An error fired while (or after) stopping is the browser closing the recognition.
        if (stoppingRef.current || phaseRef.current !== 'speaking') return;
        transcriptFailed.current = true;
        setTranscriptState('unavailable');
        setTranscriptProblem(state === 'recording' && !NOT_A_CLASH.has(code) ? 'clash' : 'failed');
      });
    });
  }

  function retrySave() {
    const done = pendingDone.current;
    if (done) void saveDone(done);
  }

  return {
    phase,
    now,
    prepRemainingMs: Math.max(0, prepEndsAt - now),
    speakRemainingMs:
      phase === 'prep'
        ? (speakMs ?? 0)
        : phase === 'done'
          ? 0
          : Math.max(0, (speakEndsAt ?? now) - now),
    notes,
    setNotes,
    startSpeaking,
    stopSpeaking,
    skipPrep,
    stopping,
    recordingState,
    transcriptState,
    transcriptProblem,
    downloadUrl,
    recording,
    recordingId,
    forgetRecording: () => {
      setRecording(undefined);
      setRecordingId(undefined);
    },
    transcript,
    metrics,
    finished,
    saveFailed,
    retrySave,
  };
}
