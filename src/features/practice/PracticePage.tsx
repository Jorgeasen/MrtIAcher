import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import type { TaskSpec } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import type { TaskContent } from '../../content/taskContent';
import { toScorableTask } from '../../content/toScorableTask';
import { useTaskContent } from '../../content/useTaskContent';
import type { Attempt } from '../../data/attempts';
import { requestPersistentStorage } from '../../data/requestPersistentStorage';
import { useRepositories } from '../../data/RepositoryProvider';
import { scoreTask } from '../../domain/taskScoring';
import type { ObjectiveActivity } from '../../domain/types';
import { LoadError } from '../../ui/LoadError';
import { audioUrl } from '../listening/audioUrl';
import { PracticePlayer } from '../listening/PracticePlayer';
import { TaskReview } from '../tasks/TaskReview';
import { TaskView } from '../tasks/TaskView';
import { abandoned, newTaskAttempt, resumePath, reviewPath } from './attemptHelpers';

function isObjectiveActivity(value: string | undefined): value is ObjectiveActivity {
  return value === 'reading' || value === 'listening';
}

function findTaskSpec(task: TaskContent): TaskSpec | undefined {
  return getExamSpec(task.level).activities[task.activity].tasks.find((s) => s.id === task.slot);
}

function Message({ text, activity }: { text: string; activity?: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <p>{text}</p>
      {activity && (
        <Link to={`/${activity}`} className="text-indigo-700 underline">
          {t('practice.back')}
        </Link>
      )}
    </div>
  );
}

export function PracticePage() {
  const { t } = useTranslation();
  const { activity, taskId } = useParams();
  const loaded = useTaskContent(taskId ? [taskId] : []);
  if (loaded.status === 'loading') return <p>{t('common.loading')}</p>;
  if (loaded.status === 'error') return <LoadError onRetry={loaded.retry} />;
  const task = taskId ? loaded.tasks.get(taskId) : undefined;
  if (!isObjectiveActivity(activity) || !task || task.activity !== activity) {
    return (
      <Message
        text={t('practice.notFound')}
        activity={isObjectiveActivity(activity) ? activity : undefined}
      />
    );
  }
  const taskSpec = findTaskSpec(task);
  if (!taskSpec) return <Message text={t('practice.notFound')} activity={activity} />;
  return <PracticeRunner key={task.id} task={task} taskSpec={taskSpec} />;
}

type Start =
  | { phase: 'conflict'; existing: Attempt }
  | { phase: 'ready'; attempt: Attempt }
  | { phase: 'error' };

function PracticeRunner({ task, taskSpec }: { task: TaskContent; taskSpec: TaskSpec }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { attempts } = useRepositories();
  const [start, setStart] = useState<Start | undefined>();
  const begun = useRef<Promise<Start> | null>(null);

  async function begin(): Promise<Start> {
    try {
      const existing = await attempts.getInProgress(task.activity);
      if (existing) {
        const same = existing.mode === 'task' && existing.tasks[0]?.taskId === task.id;
        return same ? { phase: 'ready', attempt: existing } : { phase: 'conflict', existing };
      }
      return { phase: 'ready', attempt: await create() };
    } catch (error) {
      console.error('Could not start the practice', error);
      return { phase: 'error' };
    }
  }

  async function create(): Promise<Attempt> {
    const attempt = newTaskAttempt(task);
    await attempts.save(attempt);
    void requestPersistentStorage();
    return attempt;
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
  if (start.phase === 'error')
    return <Message text={t('practice.loadError')} activity={task.activity} />;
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
          <button
            type="button"
            className="rounded bg-indigo-600 px-3 py-2 text-sm text-white"
            onClick={() => void discardAndStart(existing)}
          >
            {t('practice.discardAndStart')}
          </button>
        </div>
      </div>
    );
  }
  return (
    <PracticeBody
      task={task}
      taskSpec={taskSpec}
      initial={start.attempt}
      onDone={(attempt) => void navigate(reviewPath(attempt))}
    />
  );
}

function PracticeBody({
  task,
  taskSpec,
  initial,
  onDone,
}: {
  task: TaskContent;
  taskSpec: TaskSpec;
  initial: Attempt;
  onDone: (attempt: Attempt) => void;
}) {
  const { t } = useTranslation();
  const { attempts } = useRepositories();
  const [attempt, setAttempt] = useState(initial);
  const latest = useRef(initial);
  const [saveFailed, setSaveFailed] = useState(false);
  const [checking, setChecking] = useState(false);

  async function persist(next: Attempt): Promise<boolean> {
    latest.current = next;
    setAttempt(next);
    try {
      await attempts.save(next);
      setSaveFailed(false);
      return true;
    } catch (error) {
      console.error('Could not save the attempt', error);
      setSaveFailed(true);
      return false;
    }
  }

  function patchTask(patch: Partial<Attempt['tasks'][number]>): Attempt {
    const [current, ...others] = latest.current.tasks;
    if (!current) return latest.current;
    return { ...latest.current, tasks: [{ ...current, ...patch }, ...others] };
  }

  const current = attempt.tasks[0];
  const answers = current?.answers ?? {};

  function change(itemId: string, value: string) {
    const prior = latest.current.tasks[0]?.answers ?? {};
    void persist(patchTask({ answers: { ...prior, [itemId]: value } }));
  }

  async function check() {
    setChecking(true);
    const before = latest.current;
    const score = scoreTask(toScorableTask(task, taskSpec), latest.current.tasks[0]?.answers ?? {});
    const done: Attempt = {
      ...patchTask({ score }),
      status: 'completed',
      finishedAt: Date.now(),
    };
    if (await persist(done)) onDone(done);
    else {
      // The completed version never reached storage: go back to the in-progress one.
      latest.current = before;
      setAttempt(before);
      setChecking(false);
    }
  }

  const stimulus = task.stimulus;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{task.title}</h1>
      <p>{task.instructions}</p>
      {stimulus?.kind === 'audio' && (
        <PracticePlayer
          src={audioUrl(stimulus.audio, stimulus.scriptHash)}
          durationSeconds={stimulus.durationSeconds}
          examPlays={taskSpec.playCount}
          plays={current?.plays ?? 0}
          onPlaysChange={(plays) => void persist(patchTask({ plays }))}
        />
      )}
      <TaskView
        task={task}
        taskSpec={taskSpec}
        answers={answers}
        onChange={change}
        disabled={checking}
      />
      {saveFailed && (
        <p role="alert" className="text-sm text-red-700">
          {t('practice.saveError')}
        </p>
      )}
      <button
        type="button"
        disabled={checking}
        onClick={() => void check()}
        className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60"
      >
        {t('practice.checkAnswers')}
      </button>
    </div>
  );
}

export function PracticeReviewPage() {
  const { t } = useTranslation();
  const { attempts } = useRepositories();
  const { activity, taskId, attemptId } = useParams();
  const loaded = useTaskContent(taskId ? [taskId] : []);
  const [attempt, setAttempt] = useState<Attempt | null | undefined | 'error'>();

  useEffect(() => {
    let active = true;
    void (attemptId ? attempts.get(attemptId) : Promise.resolve(undefined))
      .then((a) => a ?? null)
      .catch((error: unknown) => {
        console.error('Could not load the attempt', error);
        return 'error' as const;
      })
      .then((a) => {
        if (active) setAttempt(a);
      });
    return () => {
      active = false;
    };
  }, [attempts, attemptId]);

  if (attempt === undefined || loaded.status === 'loading') return <p>{t('practice.loading')}</p>;
  if (loaded.status === 'error') return <LoadError onRetry={loaded.retry} />;
  const task = taskId ? loaded.tasks.get(taskId) : undefined;
  if (attempt === 'error') {
    return (
      <Message
        text={t('practice.loadError')}
        activity={isObjectiveActivity(activity) ? activity : undefined}
      />
    );
  }
  const score = attempt?.tasks.find((a) => a.taskId === taskId)?.score;
  if (!attempt || !task || !score || !isObjectiveActivity(activity)) {
    return (
      <Message
        text={t('practice.notFound')}
        activity={isObjectiveActivity(activity) ? activity : undefined}
      />
    );
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">
        {t('practice.reviewTitle')}: {task.title}
      </h1>
      <TaskReview task={task} score={score} attempt={attempt} />
      <Link
        to={`/${activity}`}
        className="inline-block rounded border border-slate-300 bg-white px-3 py-2 text-sm"
      >
        {t('practice.another')}
      </Link>
    </div>
  );
}
