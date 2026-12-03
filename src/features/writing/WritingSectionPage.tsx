import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { getExamSpec } from '../../content/examSpecs';
import { useTaskContent } from '../../content/useTaskContent';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import type { Level } from '../../domain/types';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';
import { LoadError } from '../../ui/LoadError';
import { LINK_CLASS } from '../../ui/linkClass';
import type { HeaderSkill } from '../../ui/PageHeader';
import { SkillFrame } from '../../ui/SkillFrame';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { ClockBadge, SubmitProblem } from '../section/SectionChrome';
import { forMock, sectionInProgress, type MockSectionMode } from '../section/sectionMock';
import { useSectionClock } from '../section/useSectionClock';
import { useSectionStart } from '../section/useSectionStart';
import { writingChips } from '../tasks/taskHeader';
import { useWritingAttempt } from './useWritingAttempt';
import { DiscardButton, HandInButton, TextSaveWarning } from './WritingChrome';
import {
  resolveWritingTasks,
  withMedium,
  writingAttemptPath,
  type WritingMedium,
  type WritingSectionTask,
} from './writingHelpers';
import { WritingTaskView } from './WritingTaskView';

type View =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'idle' }
  | { phase: 'conflict'; existing: Attempt }
  | { phase: 'resume'; existing: Attempt }
  | { phase: 'run'; attempt: Attempt };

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
 * Full writing section: start, resume or discard, then both tasks under the official clock.
 * With `mock`, the section is a step of a mock exam (see `MockSectionMode`).
 */
export function WritingSectionPage({ mock }: { mock?: MockSectionMode } = {}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { attempts } = useRepositories();
  const [search] = useSearchParams();
  const [medium, setMedium] = useState<WritingMedium>(
    search.get('medium') === 'paper' ? 'paper' : 'typed',
  );
  const [view, setView] = useState<View>({ phase: 'loading' });
  const sectionAttempt =
    view.phase === 'resume' ? view.existing : view.phase === 'run' ? view.attempt : undefined;
  const loaded = useTaskContent(sectionAttempt?.tasks.map((task) => task.taskId) ?? []);
  const { start, starting, problem } = useSectionStart(
    'writing',
    (attempt) => {
      setView({ phase: 'run', attempt });
      mock?.onStarted(attempt);
    },
    mock?.level,
  );
  const backPath = mock?.backPath ?? '/writing';
  const mockExamId = mock?.mockExamId;

  useEffect(() => {
    let active = true;
    sectionInProgress(attempts, 'writing', mockExamId).then(
      (existing) => {
        if (!active) return;
        if (!existing) setView({ phase: 'idle' });
        else if (existing.mode === 'task') setView({ phase: 'conflict', existing });
        else if ((existing.deadlineAt ?? 0) <= Date.now()) {
          // Time ran out while the app was closed: go straight in; it hands in what was saved.
          setView({ phase: 'run', attempt: existing });
        } else setView({ phase: 'resume', existing });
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
  const skill: HeaderSkill = mock ? 'mock' : 'writing';

  // A running section has its own header: the title of the task on screen.
  if (view.phase === 'run' && loaded.status === 'ready') {
    const tasks = resolveWritingTasks(view.attempt, loaded.tasks);
    if (tasks) {
      return (
        <WritingSection
          key={view.attempt.id}
          initial={view.attempt}
          tasks={tasks}
          skill={skill}
          {...(mock?.crumb ? { crumb: mock.crumb } : {})}
          onSubmitted={(done) =>
            mock
              ? mock.onFinished(done)
              : void navigate(writingAttemptPath(done.id), { replace: true })
          }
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
          loaded.status === 'ready' && resolveWritingTasks(view.existing, loaded.tasks) !== null;
        return (
          <>
            {loaded.status === 'error' ? (
              <LoadError onRetry={loaded.retry} />
            ) : loaded.status === 'loading' ? (
              <p>{t('common.loading')}</p>
            ) : (
              <p>{t(playable ? 'section.inProgress' : 'section.unavailableTasks')}</p>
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
          <IdleScreen
            medium={medium}
            level={mock?.level}
            onMedium={setMedium}
            onStart={() => void start((attempt) => forMock(withMedium(attempt, medium), mock))}
            starting={starting}
            problem={problem}
          />
        );
    }
  })();

  return (
    <SkillFrame title={t('nav.writing')} skill={skill} crumb={mock?.crumb}>
      {body}
    </SkillFrame>
  );
}

function IdleScreen({
  medium,
  level,
  onMedium,
  onStart,
  starting,
  problem,
}: {
  medium: WritingMedium;
  level?: Level;
  onMedium: (medium: WritingMedium) => void;
  onStart: () => void;
  starting: boolean;
  problem: ReturnType<typeof useSectionStart>['problem'];
}) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const minutes =
    getExamSpec(level ?? settings.targetLevel).activities.writing.durationMinutes ?? 0;
  return (
    <>
      <p>{t('writing.sectionIntro', { minutes })}</p>
      <div className="space-y-1">
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={medium === 'paper'}
            onChange={(e) => onMedium(e.target.checked ? 'paper' : 'typed')}
            className="h-5 w-5"
          />
          {t('writing.paper')}
        </label>
        <p className="text-sm text-ink/75">{t('writing.paperHint')}</p>
      </div>
      {problem && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {problem.kind === 'noContent' && t('section.noContent')}
          {problem.kind !== 'noContent' && t('section.startError')}
        </p>
      )}
      <Button disabled={starting} onClick={onStart} className="w-full sm:w-auto">
        {starting ? t('section.starting') : t('section.start')}
      </Button>
    </>
  );
}

/** Both tasks with free navigation; at time-up what is written is handed in. */
function WritingSection({
  initial,
  tasks,
  skill,
  crumb,
  onSubmitted,
}: {
  initial: Attempt;
  tasks: WritingSectionTask[];
  /** The header's strip: writing's colour, or cobalt in a mock exam. */
  skill: HeaderSkill;
  /** In a mock exam: where the step sits («Mock exam · activity 3 of 4»), instead of «Writing». */
  crumb?: string;
  onSubmitted: (attempt: Attempt) => void;
}) {
  const { t } = useTranslation();
  const { attempt, setText, saveFailed, submit, submitting, submitFailed } = useWritingAttempt(
    initial,
    onSubmitted,
  );
  const clock = useSectionClock(attempt);
  const [index, setIndex] = useState(0);
  const autoSubmitted = useRef(false);

  useEffect(() => {
    if (clock.expired && !autoSubmitted.current) {
      autoSubmitted.current = true;
      void submit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock.expired]);

  const current = tasks[index];
  const entry = attempt.tasks[index];
  if (!current || !entry) return null;

  return (
    <SkillFrame
      skill={skill}
      crumb={t('section.crumb', {
        activity: crumb ?? t('nav.writing'),
        n: index + 1,
        total: tasks.length,
      })}
      title={current.task.title}
      subtitle={<ClockBadge clock={clock} />}
      chips={writingChips(current.task, current.spec, t)}
    >
      {clock.expired && (
        <div role="status" className="rounded-xl border border-warning/30 bg-warning-soft p-4">
          <p className="font-semibold">{t('section.timeUp')}</p>
          <p className="text-sm">{t('writing.timeUpHint')}</p>
        </div>
      )}
      <WritingTaskView
        key={current.task.id}
        task={current.task}
        spec={current.spec}
        text={entry.text ?? ''}
        medium={entry.medium ?? 'typed'}
        onChange={(text) => setText(current.task.id, text)}
        disabled={submitting || clock.expired}
      />
      <TextSaveWarning visible={saveFailed} />
      <SubmitProblem
        visible={submitFailed}
        disabled={submitting}
        onRetry={() => void submit(clock.expired)}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          {t('section.previous')}
        </Button>
        <Button
          variant="secondary"
          disabled={index === tasks.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          {t('section.next')}
        </Button>
      </div>
      {!clock.expired && (
        <HandInButton submitting={submitting} onConfirm={() => void submit(false)} />
      )}
    </SkillFrame>
  );
}
