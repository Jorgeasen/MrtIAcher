import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import type { TaskSpec } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import { useTaskContent } from '../../content/useTaskContent';
import type { WritingTaskContent } from '../../content/writingContent';
import { buttonClass } from '../../ui/buttonClass';
import { LoadError } from '../../ui/LoadError';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
import type { Attempt } from '../../data/attempts';
import { requestPersistentStorage } from '../../data/requestPersistentStorage';
import { useRepositories } from '../../data/RepositoryProvider';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { ClockBadge, SubmitProblem } from '../section/SectionChrome';
import { useSectionClock } from '../section/useSectionClock';
import { taskCrumb, writingChips } from '../tasks/taskHeader';
import { useWritingAttempt } from './useWritingAttempt';
import { DiscardButton, HandInButton, TextSaveWarning } from './WritingChrome';
import {
  newWritingTaskAttempt,
  writingAttemptPath,
  writingTaskSpec,
  type WritingMedium,
} from './writingHelpers';
import { WritingTaskView } from './WritingTaskView';

/** A screen of the writing practice without its task on show (loading, conflict, a problem). */
function Frame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <SkillFrame title={t('nav.writing')} skill="writing">
      {children}
    </SkillFrame>
  );
}

function Message({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <Frame>
      <p>{text}</p>
      <Link to="/writing" className={LINK_CLASS}>
        {t('practice.back')}
      </Link>
    </Frame>
  );
}

export function WritingPracticePage() {
  const { t } = useTranslation();
  const { taskId } = useParams();
  const [search] = useSearchParams();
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
  const task = taskId ? loaded.tasks.getWriting(taskId) : undefined;
  const spec = task && writingTaskSpec(task.level, task.slot);
  if (!task || !spec) return <Message text={t('practice.notFound')} />;
  const medium: WritingMedium = search.get('medium') === 'paper' ? 'paper' : 'typed';
  return <PracticeRunner key={task.id} task={task} spec={spec} medium={medium} />;
}

type Start =
  | { phase: 'conflict'; existing: Attempt }
  | { phase: 'ready'; attempt: Attempt }
  | { phase: 'error' };

function PracticeRunner({
  task,
  spec,
  medium,
}: {
  task: WritingTaskContent;
  spec: TaskSpec;
  medium: WritingMedium;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { attempts } = useRepositories();
  const [start, setStart] = useState<Start | undefined>();
  const begun = useRef<Promise<Start> | null>(null);

  async function create(): Promise<Attempt> {
    const attempt = newWritingTaskAttempt(task, medium, Date.now());
    await attempts.save(attempt);
    void requestPersistentStorage();
    return attempt;
  }

  async function begin(): Promise<Start> {
    try {
      const existing = await attempts.getInProgress('writing');
      if (existing) {
        const same = existing.mode === 'task' && existing.tasks[0]?.taskId === task.id;
        return same ? { phase: 'ready', attempt: existing } : { phase: 'conflict', existing };
      }
      return { phase: 'ready', attempt: await create() };
    } catch (error) {
      console.error('Could not start the writing practice', error);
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
      initial={start.attempt}
      onSubmitted={(a) => void navigate(writingAttemptPath(a.id), { replace: true })}
    />
  );
}

function PracticeBody({
  task,
  spec,
  initial,
  onSubmitted,
}: {
  task: WritingTaskContent;
  spec: TaskSpec;
  initial: Attempt;
  onSubmitted: (attempt: Attempt) => void;
}) {
  const { t } = useTranslation();
  const { attempt, setText, saveFailed, submit, submitting, submitFailed } = useWritingAttempt(
    initial,
    onSubmitted,
  );
  const [timerStart, setTimerStart] = useState<number | undefined>();
  const entry = attempt.tasks[0];
  // Optional guide clock: half of the section time, no automatic hand-in.
  const minutes = (getExamSpec(attempt.level).activities.writing.durationMinutes ?? 0) / 2;

  return (
    <SkillFrame
      skill="writing"
      crumb={taskCrumb(task, t)}
      title={task.title}
      chips={writingChips(task, spec, t)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={timerStart !== undefined}
            onChange={(e) => setTimerStart(e.target.checked ? Date.now() : undefined)}
            className="h-5 w-5"
          />
          {t('writing.timeMyself', { minutes })}
        </label>
        {timerStart !== undefined && <PracticeClock startedAt={timerStart} minutes={minutes} />}
      </div>
      <WritingTaskView
        task={task}
        spec={spec}
        text={entry?.text ?? ''}
        medium={entry?.medium ?? 'typed'}
        onChange={(text) => setText(task.id, text)}
        disabled={submitting}
      />
      <TextSaveWarning visible={saveFailed} />
      <SubmitProblem visible={submitFailed} disabled={submitting} onRetry={() => void submit()} />
      <HandInButton submitting={submitting} onConfirm={() => void submit()} />
    </SkillFrame>
  );
}

function PracticeClock({ startedAt, minutes }: { startedAt: number; minutes: number }) {
  const { t } = useTranslation();
  const clock = useSectionClock({ startedAt, deadlineAt: startedAt + minutes * 60_000 });
  return (
    <div className="space-y-1">
      <ClockBadge clock={clock} />
      {clock.expired && (
        <p className="text-sm font-semibold text-warning">{t('writing.practiceTimeUp')}</p>
      )}
    </div>
  );
}
