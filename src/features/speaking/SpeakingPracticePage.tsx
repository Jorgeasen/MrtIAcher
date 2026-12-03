import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import type { TaskSpec } from '../../content/examSpec';
import { getRubric } from '../../content/rubrics';
import type { SpeakingTaskContent } from '../../content/speakingContent';
import { useTaskContent } from '../../content/useTaskContent';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';
import { FIELD_BASE_CLASS } from '../../ui/fieldClass';
import { LoadError } from '../../ui/LoadError';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
import { Card } from '../../ui/Card';
import type { Attempt } from '../../data/attempts';
import { SPEAKING_CAPTURES, type SpeakingCapture } from '../../data/settings';
import { requestPersistentStorage } from '../../data/requestPersistentStorage';
import { useRepositories } from '../../data/RepositoryProvider';
import { defaultSpeakingCapture } from '../../speech/platform';
import { useSpeech } from '../../speech/SpeechProvider';
import { CopyPackage } from '../grading/CopyPackage';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { formatClock } from '../section/useSectionClock';
import { taskCrumb } from '../tasks/taskHeader';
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

/** A screen of the speaking practice without its task on show (loading, conflict, a problem). */
function Frame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <SkillFrame title={t('nav.speaking')} skill="speaking">
      {children}
    </SkillFrame>
  );
}

function Message({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <Frame>
      <p>{text}</p>
      <Link to="/speaking" className={LINK_CLASS}>
        {t('practice.back')}
      </Link>
    </Frame>
  );
}

export function SpeakingPracticePage() {
  const { t } = useTranslation();
  const { taskId } = useParams();
  const loaded = useTaskContent(taskId ? [taskId] : []);
  if (loaded.status === 'loading') {
    return (
      <Frame>
        <p>{t('common.loading')}</p>
      </Frame>
    );
  }
  if (loaded.status === 'error') {
    return (
      <Frame>
        <LoadError onRetry={loaded.retry} />
      </Frame>
    );
  }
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

  if (!start) {
    return (
      <Frame>
        <p>{t('practice.loading')}</p>
      </Frame>
    );
  }
  if (start.phase === 'error') return <Message text={t('practice.loadError')} />;
  if (start.phase === 'conflict') {
    const { existing } = start;
    return (
      <Frame>
        <p>{t('practice.conflict')}</p>
        <div className="flex flex-wrap items-start gap-2">
          <Link to={resumePath(existing)} className={buttonClass('secondary', 'sm')}>
            {t('practice.continueCurrent')}
          </Link>
          <DiscardButton onConfirm={() => void discardAndStart(existing)}>
            {t('practice.discardAndStart')}
          </DiscardButton>
        </div>
      </Frame>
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
    <SkillFrame
      skill={task.activity}
      crumb={taskCrumb(task, t)}
      title={task.title}
      chips={[task.level]}
    >
      <SpeakingCard task={task} spec={spec} />

      {isDialogue && phase !== 'done' && (
        <section className="space-y-2">
          <p className="text-sm">{t('speaking.dialogueIntro')}</p>
          <PassButtons voicePass={voicePass} level={attempt.level} />
        </section>
      )}

      {phase === 'prep' && (
        <section className="space-y-3">
          {session.prepRemainingMs > 0 ? (
            <div className="flex flex-wrap items-center gap-3">
              <p role="timer" className="text-lg font-extrabold tabular-nums">
                {t('speaking.prepTime', { time: formatClock(session.prepRemainingMs) })}
              </p>
              <Button variant="secondary" size="sm" onClick={session.skipPrep}>
                {t('speaking.skipPrep')}
              </Button>
            </div>
          ) : (
            <p className="font-semibold">{t('speaking.prepOver')}</p>
          )}
        </section>
      )}

      {phase !== 'done' && (
        <section className="space-y-1">
          <label className="block space-y-1">
            <span className="font-semibold">{t('speaking.notes')}</span>
            <textarea
              value={session.notes}
              onChange={(e) => session.setNotes(e.target.value)}
              rows={5}
              className={`${FIELD_BASE_CLASS} block w-full p-2`}
            />
          </label>
          <p className="text-sm text-ink/75">{t('speaking.notesHint')}</p>
        </section>
      )}

      {phase === 'prep' && (
        <section className="space-y-2">
          {isDialogue && (
            <div className="space-y-1">
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={record}
                  onChange={(e) => setRecord(e.target.checked)}
                  className="h-5 w-5"
                />
                {t('speaking.record')}
              </label>
              <p className="text-sm text-warning">{t('speaking.recordWarning')}</p>
            </div>
          )}
          {wantsRecording && !recordingSupported && (
            <p className="text-sm text-warning">{t('speaking.recordingUnsupported')}</p>
          )}
          {choosesCapture && (
            <CaptureChoice
              value={capture}
              onChange={(value) => void update({ speakingCapture: value })}
            />
          )}
          {wantsTranscript && (
            <p className="text-sm text-warning">{t('speaking.transcriptionOn')}</p>
          )}
          {session.prepRemainingMs === 0 && (
            <>
              <Button
                className="w-full sm:w-auto"
                // The microphone opens inside this tap and nowhere else.
                onClick={() =>
                  session.startSpeaking({ record: wantsRecording, transcribe: wantsTranscript })
                }
              >
                {t('speaking.start')}
              </Button>
              {((wantsRecording && recordingSupported) || wantsTranscript) && (
                <p className="text-sm text-ink/75">{t('speaking.startHint')}</p>
              )}
            </>
          )}
        </section>
      )}

      {phase === 'speaking' && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <p role="timer" className="text-lg font-extrabold tabular-nums">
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
          <Button
            className="w-full sm:w-auto"
            disabled={session.stopping}
            onClick={() => void session.stopSpeaking()}
          >
            {session.stopping ? t('speaking.stopping') : t('speaking.finish')}
          </Button>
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
    </SkillFrame>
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
      <p id="speaking-capture" className="font-semibold">
        {t('speaking.capture.legend')}
      </p>
      <div
        role="radiogroup"
        aria-labelledby="speaking-capture"
        aria-describedby="speaking-capture-hint"
        className="space-y-1"
      >
        {SPEAKING_CAPTURES.map((choice) => (
          <label key={choice} className="flex min-h-11 items-center gap-2">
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
      <p id="speaking-capture-hint" className="text-sm text-ink/75">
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
    return <p className="text-sm text-warning">{t('speaking.rubricMissing', { level })}</p>;
  }
  return (
    <div className="space-y-3">
      {transcriptPackage !== undefined && (
        <div className="space-y-1">
          <p className="text-sm text-ink/75">{t('speaking.packageHint')}</p>
          <CopyPackage text={transcriptPackage} variant="secondary" />
        </div>
      )}
      <div className="space-y-1">
        <p className="text-sm text-ink/75">{t('speaking.passHint')}</p>
        <CopyPackage
          text={voicePass}
          label={t('speaking.copyPass')}
          boxLabel={t('speaking.passLabel')}
          variant="secondary"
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
      <h2 className="text-xl font-extrabold">{t('speaking.done')}</h2>

      {recording && <RecordingPlayer recording={recording} />}
      {recording && session.recordingId !== undefined && (
        <DeleteRecordingButton
          recordingId={session.recordingId}
          onDeleted={session.forgetRecording}
        />
      )}
      {session.recordingState === 'save-failed' && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-danger/30 bg-danger-soft p-3"
        >
          <p className="text-sm font-semibold text-danger">{t('speaking.saveFailed')}</p>
          {session.downloadUrl && (
            <a
              href={session.downloadUrl}
              download={recordingFileName(task.id, recording?.mimeType ?? '')}
              className={`inline-block ${LINK_CLASS}`}
            >
              {t('speaking.download')}
            </a>
          )}
        </div>
      )}
      <SpeakingProblems recordingState={session.recordingState} transcriptState="off" />
      <TranscriptionNotice problem={session.transcriptProblem} />

      {transcript !== undefined && (
        <Card as="section" aria-labelledby="speaking-transcript" className="space-y-1">
          <h2 id="speaking-transcript" className="text-lg font-extrabold">
            {t('speaking.transcript')}
          </h2>
          <p className="text-xs text-ink/75">{t('speaking.transcriptNote')}</p>
          <p className="rounded-lg bg-canvas p-3 break-words whitespace-pre-wrap">{transcript}</p>
        </Card>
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
          <p className="text-sm font-semibold text-danger">{t('speaking.attemptSaveError')}</p>
          <Button variant="secondary" size="sm" onClick={session.retrySave}>
            {t('speaking.retry')}
          </Button>
        </div>
      )}
      {finished && (
        <Button className="w-full sm:w-auto" onClick={() => onContinue(finished.id)}>
          {t('speaking.toMarks')}
        </Button>
      )}
    </section>
  );
}
