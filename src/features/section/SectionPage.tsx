import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { getExamSpec } from '../../content/examSpecs';
import { useTaskContent } from '../../content/useTaskContent';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import type { Level, ObjectiveActivity } from '../../domain/types';
import { LoadError } from '../../ui/LoadError';
import { unlockAudio } from '../listening/sharedAudio';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { ListeningSection } from './ListeningSection';
import { ReadingSection } from './ReadingSection';
import { resolveSectionTasks, resultsPath } from './sectionHelpers';
import { forMock, sectionInProgress, type MockSectionMode } from './sectionMock';
import { useSectionStart } from './useSectionStart';

type View =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'idle' }
  | { phase: 'conflict'; existing: Attempt }
  | { phase: 'resume'; existing: Attempt }
  | { phase: 'run'; attempt: Attempt; audioUnlocked: boolean };

function Message({ text, backPath }: { text: string; backPath?: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <p>{text}</p>
      {backPath && (
        <Link to={backPath} className="text-indigo-700 underline">
          {t('practice.back')}
        </Link>
      )}
    </div>
  );
}

/** Reading or listening section; `activity` comes from the route unless given (mock mode). */
export function SectionPage({
  activity: given,
  mock,
}: {
  activity?: ObjectiveActivity;
  mock?: MockSectionMode;
}) {
  const { t } = useTranslation();
  const params = useParams();
  const activity = given ?? params.activity;
  if (activity !== 'reading' && activity !== 'listening') {
    return <Message text={t('activity.notFound')} />;
  }
  return <SectionFlow key={activity} activity={activity} mock={mock} />;
}

function SectionFlow({ activity, mock }: { activity: ObjectiveActivity; mock?: MockSectionMode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { attempts } = useRepositories();
  const [view, setView] = useState<View>({ phase: 'loading' });
  const sectionAttempt =
    view.phase === 'resume' ? view.existing : view.phase === 'run' ? view.attempt : undefined;
  const loaded = useTaskContent(sectionAttempt?.tasks.map((t) => t.taskId) ?? []);
  const { start, starting, problem } = useSectionStart(
    activity,
    (attempt) => {
      setView({ phase: 'run', attempt, audioUnlocked: true });
      mock?.onStarted(attempt);
    },
    mock?.level,
  );
  const backPath = mock?.backPath ?? `/${activity}`;
  const mockExamId = mock?.mockExamId;

  useEffect(() => {
    let active = true;
    sectionInProgress(attempts, activity, mockExamId).then(
      (existing) => {
        if (!active) return;
        if (!existing) setView({ phase: 'idle' });
        else if (existing.mode === 'task') setView({ phase: 'conflict', existing });
        else if ((existing.deadlineAt ?? 0) <= Date.now()) {
          // Time ran out while the app was closed: go straight in; it hands in with "Time's up".
          setView({ phase: 'run', attempt: existing, audioUnlocked: false });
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
  }, [attempts, activity, mockExamId]);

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

  const button = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm';
  const primary = 'rounded bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-60';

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
          <p>{t('practice.conflict')}</p>
          <div className="flex flex-wrap gap-2">
            <Link to={resumePath(view.existing)} className={button}>
              {t('practice.continueCurrent')}
            </Link>
            <button type="button" className={primary} onClick={() => void discard(view.existing)}>
              {t('practice.discardAndStart')}
            </button>
          </div>
        </div>
      );
    case 'resume': {
      const playable =
        loaded.status === 'ready' && resolveSectionTasks(view.existing, loaded.tasks) !== null;
      return (
        <div className="space-y-3">
          {loaded.status === 'error' ? (
            <LoadError onRetry={loaded.retry} />
          ) : loaded.status === 'loading' ? (
            <p>{t('common.loading')}</p>
          ) : (
            <p>{t(playable ? 'section.inProgress' : 'section.unavailableTasks')}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {playable && (
              <button
                type="button"
                className={primary}
                onClick={() => {
                  const listening = view.existing.activity === 'listening';
                  if (listening) unlockAudio();
                  setView({ phase: 'run', attempt: view.existing, audioUnlocked: listening });
                }}
              >
                {t('section.continue')}
              </button>
            )}
            <button type="button" className={button} onClick={() => void discard(view.existing)}>
              {t('section.discard')}
            </button>
          </div>
        </div>
      );
    }
    case 'run': {
      const tasks = resolveSectionTasks(view.attempt, loaded.tasks);
      if (!tasks) return <Message text={t('section.unavailableTasks')} backPath={backPath} />;
      const finished = (done: Attempt) =>
        mock ? mock.onFinished(done) : void navigate(resultsPath(done), { replace: true });
      return view.attempt.activity === 'listening' ? (
        <ListeningSection
          key={view.attempt.id}
          initial={view.attempt}
          tasks={tasks}
          audioUnlocked={view.audioUnlocked}
          onFinished={finished}
        />
      ) : (
        <ReadingSection
          key={view.attempt.id}
          initial={view.attempt}
          tasks={tasks}
          onFinished={finished}
        />
      );
    }
    case 'idle':
      return (
        <IdleScreen
          activity={activity}
          level={mock?.level}
          onStart={() => {
            if (activity === 'listening') unlockAudio();
            void start((attempt) => forMock(attempt, mock));
          }}
          starting={starting}
          problem={problem}
        />
      );
  }
}

function IdleScreen({
  activity,
  level,
  onStart,
  starting,
  problem,
}: {
  activity: ObjectiveActivity;
  level?: Level;
  onStart: () => void;
  starting: boolean;
  problem: ReturnType<typeof useSectionStart>['problem'];
}) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const minutes =
    getExamSpec(level ?? settings.targetLevel).activities[activity].durationMinutes ?? 0;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t(`nav.${activity}`)}</h1>
      <p>{t('section.intro', { minutes })}</p>
      {activity === 'listening' && <p>{t('section.introListening')}</p>}
      {problem && (
        <p role="alert" className="text-sm text-red-700">
          {problem.kind === 'noContent' && t('section.noContent')}
          {problem.kind === 'audio' &&
            t('section.audioMissing', { titles: problem.titles.join(', ') })}
          {problem.kind === 'error' && t('section.startError')}
        </p>
      )}
      <button
        type="button"
        disabled={starting}
        onClick={onStart}
        className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60"
      >
        {starting ? t('section.starting') : t('section.start')}
      </button>
    </div>
  );
}
