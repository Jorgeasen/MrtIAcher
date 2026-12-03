import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';
import { FIELD_BASE_CLASS } from '../../ui/fieldClass';
import { LoadError } from '../../ui/LoadError';
import { LINK_CLASS } from '../../ui/linkClass';
import type { HeaderSkill } from '../../ui/PageHeader';
import { SkillFrame } from '../../ui/SkillFrame';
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

interface HeaderProps {
  /** The header's strip: speaking's colour, or cobalt in a mock exam. */
  skill: HeaderSkill;
  /** In a mock exam: where the step sits («Mock exam · activity 4 of 4»). */
  crumb?: string | undefined;
}

/** Every screen of the section: its header (the page's only h1) and the content below. */
function SectionFrame({ skill, crumb, children }: HeaderProps & { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <SkillFrame title={t('speaking.section.title')} skill={skill} crumb={crumb}>
      {children}
    </SkillFrame>
  );
}

function Message({ text, backPath }: { text: string; backPath: string }) {
  const { t } = useTranslation();
  return (
    <>
      <p>{text}</p>
      <Link to={backPath} className={LINK_CLASS}>
        {t('practice.back')}
      </Link>
    </>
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

  // A section of a mock exam takes the mock's cobalt strip.
  const header: HeaderProps = { skill: mock ? 'mock' : 'speaking', crumb: mock?.crumb };

  if (view.phase === 'run' && loaded.status === 'ready') {
    const tasks = resolveSpeakingTasks(view.attempt, loaded.tasks);
    if (tasks) {
      return (
        <SectionRunner
          key={view.attempt.id}
          attempt={view.attempt}
          tasks={tasks}
          header={header}
          onFinished={mock?.onFinished}
        />
      );
    }
  }

  const body = ((): ReactNode => {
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
          <>
            <p>{t('practice.conflict')}</p>
            <div className="flex flex-wrap items-start gap-2">
              <Link to={resumePath(view.existing)} className={buttonClass('secondary', 'sm')}>
                {t('practice.continueCurrent')}
              </Link>
              <DiscardButton onConfirm={() => void discard(view.existing)}>
                {t('practice.discardAndStart')}
              </DiscardButton>
            </div>
          </>
        );
      case 'resume': {
        const playable =
          loaded.status === 'ready' && resolveSpeakingTasks(view.existing, loaded.tasks) !== null;
        return (
          <>
            {loaded.status === 'error' ? (
              <LoadError onRetry={loaded.retry} />
            ) : loaded.status === 'loading' ? (
              <p>{t('common.loading')}</p>
            ) : (
              <p>{t(playable ? 'speaking.section.inProgress' : 'section.unavailableTasks')}</p>
            )}
            <div className="flex flex-wrap items-start gap-2">
              {playable && (
                <Button onClick={() => setView({ phase: 'run', attempt: view.existing })}>
                  {t('section.continue')}
                </Button>
              )}
              <DiscardButton onConfirm={() => void discard(view.existing)}>
                {t('section.discard')}
              </DiscardButton>
            </div>
          </>
        );
      }
      case 'run':
        // With its tasks it returned above: here only tasks that are gone.
        return <Message text={t('section.unavailableTasks')} backPath={backPath} />;
      case 'idle':
        return (
          <>
            <p>{t('speaking.section.intro', { minutes: speakingSectionPrepMinutes(level) })}</p>
            {problem && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {t(problem === 'noContent' ? 'section.noContent' : 'section.startError')}
              </p>
            )}
            <Button disabled={starting} className="w-full sm:w-auto" onClick={() => void start()}>
              {starting ? t('speaking.section.starting') : t('speaking.section.start')}
            </Button>
          </>
        );
    }
  })();

  return <SectionFrame {...header}>{body}</SectionFrame>;
}

function SectionRunner({
  attempt,
  tasks,
  header,
  onFinished,
}: {
  attempt: Attempt;
  tasks: ResolvedSpeakingTask[];
  header: HeaderProps;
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
      <p className="text-sm text-warning">
        {t('speaking.rubricMissing', { level: attempt.level })}
      </p>
    ) : (
      <div className="space-y-1">
        <p className="text-sm text-ink/75">{t('speaking.section.passHint')}</p>
        <CopyPackage
          text={voicePass}
          label={t('speaking.copyPass')}
          boxLabel={t('speaking.passLabel')}
          variant="secondary"
        />
      </div>
    );

  const notes = (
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
  );

  if (phase === 'prep') {
    return (
      <SectionFrame {...header}>
        <div className="flex flex-wrap items-center gap-3">
          {session.prepRemainingMs > 0 ? (
            <>
              <p role="timer" className="text-lg font-extrabold tabular-nums">
                {t('speaking.prepTime', { time: formatClock(session.prepRemainingMs) })}
              </p>
              <Button variant="secondary" size="sm" onClick={session.skipPrep}>
                {t('speaking.skipPrep')}
              </Button>
            </>
          ) : (
            <p className="font-semibold">{t('speaking.prepOver')}</p>
          )}
        </div>
        {tasks.map(({ task, spec }, i) => (
          <section key={task.id} aria-labelledby={`section-card-${i}`} className="space-y-2">
            <h2 id={`section-card-${i}`} className="text-lg leading-snug font-extrabold">
              {t('speaking.section.cardHeading', { n: i + 1, title: task.title })}
            </h2>
            <SpeakingCard task={task} spec={spec} />
          </section>
        ))}
        {notes}
        {pass}
        <section className="space-y-2">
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
          {record && !recordingSupported && (
            <p className="text-sm text-warning">{t('speaking.recordingUnsupported')}</p>
          )}
          {session.prepRemainingMs === 0 && (
            <>
              <Button className="w-full sm:w-auto" onClick={startConversation}>
                {t('speaking.section.startConversation')}
              </Button>
              <p className="text-sm text-ink/75">{t('speaking.section.startHint')}</p>
            </>
          )}
        </section>
      </SectionFrame>
    );
  }

  if (phase === 'speaking') {
    const entry = tasks[current];
    if (!entry) return null;
    const guideMs = (entry.spec.speakingMinutesMax ?? 0) * MINUTE_MS;
    const remaining = Math.min(guideMs, Math.max(0, guideMs - (session.now - taskStartedAt)));
    return (
      <SectionFrame {...header}>
        <section aria-labelledby="section-current" className="space-y-3">
          <h2 id="section-current" className="text-xl leading-snug font-extrabold">
            {t('speaking.section.current', {
              n: current + 1,
              total: tasks.length,
              type: t(`taskType.${entry.task.type}`),
            })}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <p role="timer" className="text-lg font-extrabold tabular-nums">
              {t('speaking.section.guide', { time: formatClock(remaining) })}
            </p>
            <RecordingIndicator state={recordingState} transcribing={false} />
          </div>
          {remaining === 0 && (
            <p role="status" className="text-sm font-semibold text-warning">
              {t('speaking.section.guideOver')}
            </p>
          )}
          <SpeakingProblems recordingState={recordingState} transcriptState="off" />
          <p className="font-semibold">{entry.task.title}</p>
          <SpeakingCard task={entry.task} spec={entry.spec} />
        </section>
        {notes}
        <div className="flex flex-wrap gap-2">
          {current < tasks.length - 1 && (
            <Button variant="secondary" onClick={nextTask}>
              {t('speaking.section.next')}
            </Button>
          )}
          <Button disabled={session.stopping} onClick={() => void session.stopSpeaking()}>
            {session.stopping ? t('speaking.stopping') : t('speaking.section.finish')}
          </Button>
        </div>
        {pass}
      </SectionFrame>
    );
  }

  return (
    <SectionFrame {...header}>
      <h2 className="text-xl font-extrabold">{t('speaking.section.done')}</h2>
      {keepScreen && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-danger/30 bg-danger-soft p-3"
        >
          <p className="text-sm font-semibold text-danger">{t('speaking.saveFailed')}</p>
          {session.downloadUrl && (
            <a
              href={session.downloadUrl}
              download={recordingFileName(
                attempt.tasks[0]?.taskId ?? attempt.id,
                session.recording?.mimeType ?? '',
              )}
              className={`inline-block ${LINK_CLASS}`}
            >
              {t('speaking.download')}
            </a>
          )}
        </div>
      )}
      {session.saveFailed && (
        <div role="alert" className="space-y-2">
          <p className="text-sm font-semibold text-danger">{t('speaking.attemptSaveError')}</p>
          <Button variant="secondary" size="sm" onClick={session.retrySave}>
            {t('speaking.retry')}
          </Button>
        </div>
      )}
      {finished && (
        <Button className="w-full sm:w-auto" onClick={() => leave(finished)}>
          {t(onFinished ? 'mock.backToMock' : 'speaking.toMarks')}
        </Button>
      )}
    </SectionFrame>
  );
}
