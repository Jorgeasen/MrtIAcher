import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { getRubric } from '../../content/rubrics';
import { useTaskContent } from '../../content/useTaskContent';
import type { Attempt } from '../../data/attempts';
import { requestPersistentStorage } from '../../data/requestPersistentStorage';
import { useRepositories } from '../../data/RepositoryProvider';
import { useSpeech } from '../../speech/SpeechProvider';
import { LoadError } from '../../ui/LoadError';
import { CopyPackage } from '../grading/CopyPackage';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { forMock, sectionInProgress, type MockSectionMode } from '../section/sectionMock';
import { formatClock } from '../section/useSectionClock';
import { DiscardButton } from '../writing/WritingChrome';
import { SpeakingCard } from './SpeakingCard';
import {
  composeSpeakingSection,
  newSpeakingSectionAttempt,
  recordingFileName,
  resolveSpeakingTasks,
  speakingAttemptPath,
  speakingSectionPrepMinutes,
  speakingVoicePass,
  type ResolvedSpeakingTask,
} from './speakingHelpers';
import { RecordingIndicator, SpeakingProblems } from './SpeakingStatus';
import { usePracticeSession } from './usePracticeSession';

const MINUTE_MS = 60_000;

type View =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'idle' }
  | { phase: 'conflict'; existing: Attempt }
  | { phase: 'resume'; existing: Attempt }
  | { phase: 'run'; attempt: Attempt };

const primary = 'rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60';
const secondary = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm';

function Title() {
  const { t } = useTranslation();
  return <h1 className="text-2xl font-bold">{t('speaking.section.title')}</h1>;
}

function Message({ text, backPath }: { text: string; backPath: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <Title />
      <p>{text}</p>
      <Link to={backPath} className="text-indigo-700 underline">
        {t('practice.back')}
      </Link>
    </div>
  );
}

/**
 * Full oral section (simulacro de la parte oral): the three cards with a shared preparation, then
 * one conversation in claude.ai voice mode with a guide clock per task, and the marks afterwards.
 * With `mock`, the section is the oral part of a mock exam (see `MockSectionMode`).
 */
export function SpeakingSectionPage({ mock }: { mock?: MockSectionMode } = {}) {
  const { t } = useTranslation();
  const content = useContent();
  const { attempts } = useRepositories();
  const { settings } = useSettings();
  const [view, setView] = useState<View>({ phase: 'loading' });
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<'noContent' | 'error' | undefined>();
  const sectionAttempt =
    view.phase === 'resume' ? view.existing : view.phase === 'run' ? view.attempt : undefined;
  const loaded = useTaskContent(sectionAttempt?.tasks.map((task) => task.taskId) ?? []);
  const level = mock?.level ?? settings.targetLevel;
  const backPath = mock?.backPath ?? '/speaking';
  const mockExamId = mock?.mockExamId;

  useEffect(() => {
    let active = true;
    sectionInProgress(attempts, 'speaking', mockExamId).then(
      (existing) => {
        if (!active) return;
        if (!existing) setView({ phase: 'idle' });
        else if (existing.mode === 'task') setView({ phase: 'conflict', existing });
        else setView({ phase: 'resume', existing });
      },
      (error: unknown) => {
        console.error('Could not load the attempt in progress', error);
        if (active) setView({ phase: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [attempts, mockExamId]);

  async function start() {
    if (starting) return;
    setStarting(true);
    setProblem(undefined);
    try {
      const recent = await attempts.recentTaskIds('speaking');
      const picked = composeSpeakingSection(level, content, recent, Math.random);
      if (!picked) {
        setProblem('noContent');
        return;
      }
      // Load the cards before the attempt exists: offline, a task never opened fails here.
      const tasks = await Promise.all(picked.map((ref) => content.loadSpeaking(ref.id)));
      if (!tasks.every((task) => task !== undefined)) {
        setProblem('error');
        return;
      }
      const attempt = forMock(
        newSpeakingSectionAttempt(
          level,
          picked.map((ref) => ref.id),
          Date.now(),
        ),
        mock,
      );
      await attempts.save(attempt);
      void requestPersistentStorage();
      setView({ phase: 'run', attempt });
      mock?.onStarted(attempt);
    } catch (error) {
      console.error('Could not start the speaking section', error);
      setProblem('error');
    } finally {
      setStarting(false);
    }
  }

  async function discard(existing: Attempt) {
    try {
      await attempts.save(abandoned(existing));
      if (mock) mock.onLeave();
      else setView({ phase: 'idle' });
    } catch (error) {
      console.error('Could not discard the attempt', error);
      setView({ phase: 'error' });
    }
  }

  // Running needs the tasks; resuming shows the problem but keeps "Discard" (see below).
  if (view.phase === 'run' && loaded.status === 'loading') return <p>{t('common.loading')}</p>;
  if (view.phase === 'run' && loaded.status === 'error') {
    return <LoadError onRetry={loaded.retry} />;
  }

  switch (view.phase) {
    case 'loading':
      return <p>{t('practice.loading')}</p>;
    case 'error':
      return <Message text={t('practice.loadError')} backPath={backPath} />;
    case 'conflict':
      return (
        <div className="space-y-3">
          <Title />
          <p>{t('practice.conflict')}</p>
          <div className="flex flex-wrap gap-2">
            <Link to={resumePath(view.existing)} className={secondary}>
              {t('practice.continueCurrent')}
            </Link>
            <DiscardButton onConfirm={() => void discard(view.existing)}>
              {t('practice.discardAndStart')}
            </DiscardButton>
          </div>
        </div>
      );
    case 'resume': {
      const playable =
        loaded.status === 'ready' && resolveSpeakingTasks(view.existing, loaded.tasks) !== null;
      return (
        <div className="space-y-3">
          <Title />
          {loaded.status === 'error' ? (
            <LoadError onRetry={loaded.retry} />
          ) : loaded.status === 'loading' ? (
            <p>{t('common.loading')}</p>
          ) : (
            <p>{t(playable ? 'speaking.section.inProgress' : 'section.unavailableTasks')}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {playable && (
              <button
                type="button"
                className={primary}
                onClick={() => setView({ phase: 'run', attempt: view.existing })}
              >
                {t('section.continue')}
              </button>
            )}
            <DiscardButton onConfirm={() => void discard(view.existing)}>
              {t('section.discard')}
            </DiscardButton>
          </div>
        </div>
      );
    }
    case 'run': {
      const tasks = resolveSpeakingTasks(view.attempt, loaded.tasks);
      if (!tasks) return <Message text={t('section.unavailableTasks')} backPath={backPath} />;
      return (
        <SectionRunner
          key={view.attempt.id}
          attempt={view.attempt}
          tasks={tasks}
          onFinished={mock?.onFinished}
        />
      );
    }
    case 'idle':
      return (
        <div className="space-y-4">
          <Title />
          <p>{t('speaking.section.intro', { minutes: speakingSectionPrepMinutes(level) })}</p>
          {problem && (
            <p role="alert" className="text-sm text-red-700">
              {t(problem === 'noContent' ? 'section.noContent' : 'section.startError')}
            </p>
          )}
          <button
            type="button"
            disabled={starting}
            className={primary}
            onClick={() => void start()}
          >
            {starting ? t('speaking.section.starting') : t('speaking.section.start')}
          </button>
        </div>
      );
  }
}

function SectionRunner({
  attempt,
  tasks,
  onFinished,
}: {
  attempt: Attempt;
  tasks: ResolvedSpeakingTask[];
  /** Mock mode: called once instead of going to the marks. */
  onFinished?: (attempt: Attempt) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reported = useRef(false);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);
  const { recordingSupported } = useSpeech();
  const session = usePracticeSession(attempt, { section: true });
  const [record, setRecord] = useState(false);
  const [current, setCurrent] = useState(0);
  const [taskStartedAt, setTaskStartedAt] = useState(0);
  const voicePass = speakingVoicePass(attempt.level, tasks, getRubric(attempt.level));
  const { phase, finished, recordingState } = session;
  const keepScreen = recordingState === 'save-failed';

  const leave = useCallback(
    (done: Attempt) => {
      const report = onFinishedRef.current;
      if (!report) {
        void navigate(speakingAttemptPath(done.id), { replace: true });
      } else if (!reported.current) {
        reported.current = true;
        report(done);
      }
    },
    [navigate],
  );

  // Straight to the marks (or back to the mock exam), unless the recording could not be saved and
  // must be downloaded first.
  useEffect(() => {
    if (finished && !keepScreen) leave(finished);
  }, [finished, keepScreen, leave]);

  function startConversation() {
    setCurrent(0);
    setTaskStartedAt(Date.now());
    // The microphone opens inside this tap and nowhere else (only if the learner asked for it).
    session.startSpeaking({ record });
  }

  function nextTask() {
    setCurrent((i) => Math.min(i + 1, tasks.length - 1));
    setTaskStartedAt(Date.now());
  }

  const pass =
    voicePass === undefined ? (
      <p className="text-sm text-slate-600">
        {t('speaking.rubricMissing', { level: attempt.level })}
      </p>
    ) : (
      <div className="space-y-1">
        <p className="text-sm text-slate-600">{t('speaking.section.passHint')}</p>
        <CopyPackage
          text={voicePass}
          label={t('speaking.copyPass')}
          boxLabel={t('speaking.passLabel')}
        />
      </div>
    );

  const notes = (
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
  );

  if (phase === 'prep') {
    return (
      <div className="space-y-4">
        <Title />
        <div className="flex flex-wrap items-center gap-3">
          {session.prepRemainingMs > 0 ? (
            <>
              <p role="timer" className="text-lg font-semibold tabular-nums">
                {t('speaking.prepTime', { time: formatClock(session.prepRemainingMs) })}
              </p>
              <button type="button" className={secondary} onClick={session.skipPrep}>
                {t('speaking.skipPrep')}
              </button>
            </>
          ) : (
            <p className="font-medium">{t('speaking.prepOver')}</p>
          )}
        </div>
        {tasks.map(({ task, spec }, i) => (
          <section key={task.id} aria-labelledby={`section-card-${i}`} className="space-y-2">
            <h2 id={`section-card-${i}`} className="text-lg font-semibold">
              {t('speaking.section.cardHeading', { n: i + 1, title: task.title })}
            </h2>
            <SpeakingCard task={task} spec={spec} />
          </section>
        ))}
        {notes}
        {pass}
        <section className="space-y-2">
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
          {record && !recordingSupported && (
            <p className="text-sm text-amber-800">{t('speaking.recordingUnsupported')}</p>
          )}
          {session.prepRemainingMs === 0 && (
            <>
              <button type="button" className={primary} onClick={startConversation}>
                {t('speaking.section.startConversation')}
              </button>
              <p className="text-sm text-slate-600">{t('speaking.section.startHint')}</p>
            </>
          )}
        </section>
      </div>
    );
  }

  if (phase === 'speaking') {
    const entry = tasks[current];
    if (!entry) return null;
    const guideMs = (entry.spec.speakingMinutesMax ?? 0) * MINUTE_MS;
    const remaining = Math.min(guideMs, Math.max(0, guideMs - (session.now - taskStartedAt)));
    return (
      <div className="space-y-4">
        <Title />
        <section aria-labelledby="section-current" className="space-y-3">
          <h2 id="section-current" className="text-xl font-semibold">
            {t('speaking.section.current', {
              n: current + 1,
              total: tasks.length,
              type: t(`taskType.${entry.task.type}`),
            })}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <p role="timer" className="text-lg font-semibold tabular-nums">
              {t('speaking.section.guide', { time: formatClock(remaining) })}
            </p>
            <RecordingIndicator state={recordingState} transcribing={false} />
          </div>
          {remaining === 0 && (
            <p role="status" className="text-sm text-amber-800">
              {t('speaking.section.guideOver')}
            </p>
          )}
          <SpeakingProblems recordingState={recordingState} transcriptState="off" />
          <p className="font-medium">{entry.task.title}</p>
          <SpeakingCard task={entry.task} spec={entry.spec} />
        </section>
        {notes}
        <div className="flex flex-wrap gap-2">
          {current < tasks.length - 1 && (
            <button type="button" className={secondary} onClick={nextTask}>
              {t('speaking.section.next')}
            </button>
          )}
          <button
            type="button"
            className={primary}
            disabled={session.stopping}
            onClick={() => void session.stopSpeaking()}
          >
            {session.stopping ? t('speaking.stopping') : t('speaking.section.finish')}
          </button>
        </div>
        {pass}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Title />
      <h2 className="text-xl font-semibold">{t('speaking.section.done')}</h2>
      {keepScreen && (
        <div role="alert" className="space-y-2 rounded border border-red-300 bg-red-50 p-3">
          <p className="text-sm text-red-800">{t('speaking.saveFailed')}</p>
          {session.downloadUrl && (
            <a
              href={session.downloadUrl}
              download={recordingFileName(
                attempt.tasks[0]?.taskId ?? attempt.id,
                session.recording?.mimeType ?? '',
              )}
              className="inline-block text-indigo-700 underline"
            >
              {t('speaking.download')}
            </a>
          )}
        </div>
      )}
      {session.saveFailed && (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-red-700">{t('speaking.attemptSaveError')}</p>
          <button type="button" className={secondary} onClick={session.retrySave}>
            {t('speaking.retry')}
          </button>
        </div>
      )}
      {finished && (
        <button type="button" className={primary} onClick={() => leave(finished)}>
          {t(onFinished ? 'mock.backToMock' : 'speaking.toMarks')}
        </button>
      )}
    </div>
  );
}
