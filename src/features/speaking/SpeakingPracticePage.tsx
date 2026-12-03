import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import type { TaskSpec } from '../../content/examSpec';
import { getRubric } from '../../content/rubrics';
import type { SpeakingTaskContent } from '../../content/speakingContent';
import { useTaskContent } from '../../content/useTaskContent';
import { LoadError } from '../../ui/LoadError';
import type { Attempt } from '../../data/attempts';
import { SPEAKING_CAPTURES, type SpeakingCapture } from '../../data/settings';
import { requestPersistentStorage } from '../../data/requestPersistentStorage';
import { useRepositories } from '../../data/RepositoryProvider';
import { defaultSpeakingCapture } from '../../speech/platform';
import { useSpeech } from '../../speech/SpeechProvider';
import { CopyPackage } from '../grading/CopyPackage';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { formatClock } from '../section/useSectionClock';
import { DiscardButton } from '../writing/WritingChrome';
import { MetricsView } from './MetricsView';
import { DeleteRecordingButton } from './DeleteRecordingButton';
import { RecordingPlayer } from './RecordingPlayer';
import { SpeakingCard } from './SpeakingCard';
import { RecordingIndicator, SpeakingProblems, TranscriptionNotice } from './SpeakingStatus';
import {
  newSpeakingTaskAttempt,
  recordingFileName,
  speakingAttemptPath,
  speakingPassText,
  speakingTaskSpec,
} from './speakingHelpers';
import { usePracticeSession } from './usePracticeSession';

function Message({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <p>{text}</p>
      <Link to="/speaking" className="text-indigo-700 underline">
        {t('practice.back')}
      </Link>
    </div>
  );
}

export function SpeakingPracticePage() {
  const { t } = useTranslation();
  const { taskId } = useParams();
  const loaded = useTaskContent(taskId ? [taskId] : []);
  if (loaded.status === 'loading') return <p>{t('common.loading')}</p>;
  if (loaded.status === 'error') return <LoadError onRetry={loaded.retry} />;
  const task = taskId ? loaded.tasks.getSpeaking(taskId) : undefined;
  const spec = task && speakingTaskSpec(task.level, task);
  if (!task || !spec) return <Message text={t('practice.notFound')} />;
  return <PracticeRunner key={task.id} task={task} spec={spec} />;
}

type Start =
  | { phase: 'conflict'; existing: Attempt }
  | { phase: 'ready'; attempt: Attempt }
  | { phase: 'error' };

function PracticeRunner({ task, spec }: { task: SpeakingTaskContent; spec: TaskSpec }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { attempts } = useRepositories();
  const [start, setStart] = useState<Start | undefined>();
  const begun = useRef<Promise<Start> | null>(null);

  async function create(): Promise<Attempt> {
    const attempt = newSpeakingTaskAttempt(task, Date.now());
    await attempts.save(attempt);
    void requestPersistentStorage();
    return attempt;
  }

  async function begin(): Promise<Start> {
    try {
      const existing = await attempts.getInProgress('speaking');
      if (existing) {
        const same = existing.mode === 'task' && existing.tasks[0]?.taskId === task.id;
        return same ? { phase: 'ready', attempt: existing } : { phase: 'conflict', existing };
      }
      return { phase: 'ready', attempt: await create() };
    } catch (error) {
      console.error('Could not start the speaking practice', error);
      return { phase: 'error' };
    }
  }

  useEffect(() => {
    let active = true;
    // One shared promise: React StrictMode re-runs effects and must not create two attempts.
    begun.current ??= begin();
    void begun.current.then((s) => {
      if (active) setStart(s);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function discardAndStart(existing: Attempt) {
    try {
      await attempts.save(abandoned(existing));
      setStart({ phase: 'ready', attempt: await create() });
    } catch (error) {
      console.error('Could not replace the attempt', error);
      setStart({ phase: 'error' });
    }
  }

  if (!start) return <p>{t('practice.loading')}</p>;
  if (start.phase === 'error') return <Message text={t('practice.loadError')} />;
  if (start.phase === 'conflict') {
    const { existing } = start;
    return (
      <div className="space-y-3">
        <p>{t('practice.conflict')}</p>
        <div className="flex flex-wrap gap-2">
          <Link
            to={resumePath(existing)}
            className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {t('practice.continueCurrent')}
          </Link>
          <DiscardButton onConfirm={() => void discardAndStart(existing)}>
            {t('practice.discardAndStart')}
          </DiscardButton>
        </div>
      </div>
    );
  }
  return (
    <PracticeBody
      key={start.attempt.id}
      task={task}
      spec={spec}
      attempt={start.attempt}
      onContinue={(id) => void navigate(speakingAttemptPath(id), { replace: true })}
    />
  );
}

const primary = 'rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60';
const secondary = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm';

function PracticeBody({
  task,
  spec,
  attempt,
  onContinue,
}: {
  task: SpeakingTaskContent;
  spec: TaskSpec;
  attempt: Attempt;
  onContinue: (attemptId: string) => void;
}) {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  const { recordingSupported, transcriptionSupported } = useSpeech();
  const session = usePracticeSession(attempt);
  const isDialogue = task.type === 'oral-dialogue';
  const [record, setRecord] = useState(false);
  // Solo practice with transcription on: the learner picks how the microphone is used, since some
  // phones (Android) cannot record and transcribe at once. The last choice is kept on the device.
  const choosesCapture = !isDialogue && settings.transcription && transcriptionSupported;
  const capture: SpeakingCapture = choosesCapture
    ? (settings.speakingCapture ?? defaultSpeakingCapture())
    : 'both';
  const rubric = getRubric(attempt.level);
  const voicePass = speakingPassText({
    level: attempt.level,
    task,
    taskSpec: spec,
    rubric,
    mode: 'voice',
  });
  const { phase } = session;
  const wantsRecording = isDialogue ? record : capture !== 'transcribe';
  const wantsTranscript = !isDialogue && settings.transcription && capture !== 'record';

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{task.title}</h1>
      <SpeakingCard task={task} spec={spec} />

      {isDialogue && phase !== 'done' && (
        <section className="space-y-2">
          <p className="text-sm text-slate-700">{t('speaking.dialogueIntro')}</p>
          <PassButtons voicePass={voicePass} level={attempt.level} />
        </section>
      )}

      {phase === 'prep' && (
        <section className="space-y-3">
          {session.prepRemainingMs > 0 ? (
            <div className="flex flex-wrap items-center gap-3">
              <p role="timer" className="text-lg font-semibold tabular-nums">
                {t('speaking.prepTime', { time: formatClock(session.prepRemainingMs) })}
              </p>
              <button type="button" className={secondary} onClick={session.skipPrep}>
                {t('speaking.skipPrep')}
              </button>
            </div>
          ) : (
            <p className="font-medium">{t('speaking.prepOver')}</p>
          )}
        </section>
      )}

      {phase !== 'done' && (
        <section className="space-y-1">
          <label className="block space-y-1">
            <span className="font-medium">{t('speaking.notes')}</span>
            <textarea
              value={session.notes}
              onChange={(e) => session.setNotes(e.target.value)}
              rows={5}
              className="block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <p className="text-sm text-slate-600">{t('speaking.notesHint')}</p>
        </section>
      )}

      {phase === 'prep' && (
        <section className="space-y-2">
          {isDialogue && (
            <div className="space-y-1">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={record}
                  onChange={(e) => setRecord(e.target.checked)}
                  className="h-5 w-5"
                />
                {t('speaking.record')}
              </label>
              <p className="text-sm text-amber-800">{t('speaking.recordWarning')}</p>
            </div>
          )}
          {wantsRecording && !recordingSupported && (
            <p className="text-sm text-amber-800">{t('speaking.recordingUnsupported')}</p>
          )}
          {choosesCapture && (
            <CaptureChoice
              value={capture}
              onChange={(value) => void update({ speakingCapture: value })}
            />
          )}
          {wantsTranscript && (
            <p className="text-sm text-amber-800">{t('speaking.transcriptionOn')}</p>
          )}
          {session.prepRemainingMs === 0 && (
            <>
              <button
                type="button"
                className={primary}
                // The microphone opens inside this tap and nowhere else.
                onClick={() =>
                  session.startSpeaking({ record: wantsRecording, transcribe: wantsTranscript })
                }
              >
                {t('speaking.start')}
              </button>
              {((wantsRecording && recordingSupported) || wantsTranscript) && (
                <p className="text-sm text-slate-600">{t('speaking.startHint')}</p>
              )}
            </>
          )}
        </section>
      )}

      {phase === 'speaking' && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <p role="timer" className="text-lg font-semibold tabular-nums">
              {t('section.timeLeft', { time: formatClock(session.speakRemainingMs) })}
            </p>
            <RecordingIndicator
              state={session.recordingState}
              transcribing={session.transcriptState === 'on'}
            />
          </div>
          <SpeakingProblems
            recordingState={session.recordingState}
            transcriptState={session.transcriptState}
          />
          <button
            type="button"
            className={primary}
            disabled={session.stopping}
            onClick={() => void session.stopSpeaking()}
          >
            {session.stopping ? t('speaking.stopping') : t('speaking.finish')}
          </button>
        </section>
      )}

      {phase === 'done' && (
        <DoneView
          task={task}
          spec={spec}
          attempt={attempt}
          session={session}
          voicePass={voicePass}
          onContinue={onContinue}
        />
      )}
    </div>
  );
}

function CaptureChoice({
  value,
  onChange,
}: {
  value: SpeakingCapture;
  onChange: (value: SpeakingCapture) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1">
      <p id="speaking-capture" className="font-medium">
        {t('speaking.capture.legend')}
      </p>
      <div
        role="radiogroup"
        aria-labelledby="speaking-capture"
        aria-describedby="speaking-capture-hint"
        className="space-y-1"
      >
        {SPEAKING_CAPTURES.map((choice) => (
          <label key={choice} className="flex items-center gap-2">
            <input
              type="radio"
              name="speaking-capture"
              value={choice}
              checked={value === choice}
              onChange={() => onChange(choice)}
              className="h-5 w-5 shrink-0"
            />
            {t(`speaking.capture.${choice}`)}
          </label>
        ))}
      </div>
      <p id="speaking-capture-hint" className="text-sm text-slate-600">
        {t('speaking.capture.hint')}
      </p>
    </div>
  );
}

function PassButtons({
  voicePass,
  transcriptPackage,
  level,
}: {
  voicePass: string | undefined;
  transcriptPackage?: string;
  level: string;
}) {
  const { t } = useTranslation();
  if (voicePass === undefined) {
    return <p className="text-sm text-slate-600">{t('speaking.rubricMissing', { level })}</p>;
  }
  return (
    <div className="space-y-3">
      {transcriptPackage !== undefined && (
        <div className="space-y-1">
          <p className="text-sm text-slate-600">{t('speaking.packageHint')}</p>
          <CopyPackage text={transcriptPackage} />
        </div>
      )}
      <div className="space-y-1">
        <p className="text-sm text-slate-600">{t('speaking.passHint')}</p>
        <CopyPackage
          text={voicePass}
          label={t('speaking.copyPass')}
          boxLabel={t('speaking.passLabel')}
        />
      </div>
    </div>
  );
}

function DoneView({
  task,
  spec,
  attempt,
  session,
  voicePass,
  onContinue,
}: {
  task: SpeakingTaskContent;
  spec: TaskSpec;
  attempt: Attempt;
  session: ReturnType<typeof usePracticeSession>;
  voicePass: string | undefined;
  onContinue: (attemptId: string) => void;
}) {
  const { t } = useTranslation();
  const { recording, transcript, metrics, finished } = session;
  // A dialogue transcript holds one side of the conversation only: no transcript package for it.
  const transcriptPackage =
    transcript !== undefined && task.type !== 'oral-dialogue'
      ? speakingPassText({
          level: attempt.level,
          task,
          taskSpec: spec,
          rubric: getRubric(attempt.level),
          mode: 'transcript',
          transcript,
        })
      : undefined;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{t('speaking.done')}</h2>

      {recording && <RecordingPlayer recording={recording} />}
      {recording && session.recordingId !== undefined && (
        <DeleteRecordingButton
          recordingId={session.recordingId}
          onDeleted={session.forgetRecording}
        />
      )}
      {session.recordingState === 'save-failed' && (
        <div role="alert" className="space-y-2 rounded border border-red-300 bg-red-50 p-3">
          <p className="text-sm text-red-800">{t('speaking.saveFailed')}</p>
          {session.downloadUrl && (
            <a
              href={session.downloadUrl}
              download={recordingFileName(task.id, recording?.mimeType ?? '')}
              className="inline-block text-indigo-700 underline"
            >
              {t('speaking.download')}
            </a>
          )}
        </div>
      )}
      <SpeakingProblems recordingState={session.recordingState} transcriptState="off" />
      <TranscriptionNotice problem={session.transcriptProblem} />

      {transcript !== undefined && (
        <section aria-labelledby="speaking-transcript" className="space-y-1">
          <h2 id="speaking-transcript" className="text-lg font-semibold">
            {t('speaking.transcript')}
          </h2>
          <p className="text-xs text-slate-600">{t('speaking.transcriptNote')}</p>
          <p className="whitespace-pre-wrap break-words rounded bg-slate-50 p-2">{transcript}</p>
        </section>
      )}
      {metrics && (
        <MetricsView
          metrics={metrics}
          transcribed={transcript !== undefined}
          recorded={recording !== undefined}
        />
      )}

      <PassButtons
        voicePass={voicePass}
        transcriptPackage={transcriptPackage}
        level={attempt.level}
      />

      {session.saveFailed && (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-red-700">{t('speaking.attemptSaveError')}</p>
          <button type="button" className={secondary} onClick={session.retrySave}>
            {t('speaking.retry')}
          </button>
        </div>
      )}
      {finished && (
        <button type="button" className={primary} onClick={() => onContinue(finished.id)}>
          {t('speaking.toMarks')}
        </button>
      )}
    </section>
  );
}
