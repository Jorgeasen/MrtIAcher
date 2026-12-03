import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { getExamSpec } from '../../content/examSpecs';
import { useTaskContent } from '../../content/useTaskContent';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { formatMark } from '../../ui/formatMark';
import { LoadError } from '../../ui/LoadError';
import { TaskReview } from '../tasks/TaskReview';

function isObjective(value: string | undefined): value is 'reading' | 'listening' {
  return value === 'reading' || value === 'listening';
}

export function SectionResultsPage() {
  const { t, i18n } = useTranslation();
  const { attempts } = useRepositories();
  const { activity, attemptId } = useParams();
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

  const loaded = useTaskContent(
    attempt && attempt !== 'error' ? attempt.tasks.map((task) => task.taskId) : [],
  );

  const back = isObjective(activity) ? (
    <Link to={`/${activity}`} className="inline-block text-indigo-700 underline">
      {t('section.results.back')}
    </Link>
  ) : null;

  if (attempt === undefined || loaded.status === 'loading') return <p>{t('practice.loading')}</p>;
  if (loaded.status === 'error') return <LoadError onRetry={loaded.retry} />;
  if (attempt === 'error' || attempt === null || attempt.mode !== 'section') {
    return (
      <div className="space-y-3">
        <p>{t(attempt === 'error' ? 'practice.loadError' : 'practice.notFound')}</p>
        {back}
      </div>
    );
  }

  const exam = getExamSpec(attempt.level);
  const max = exam.activities[attempt.activity].maxRawScore;
  const scores = attempt.tasks.map((task) => task.score);
  const points = scores.reduce((sum, s) => sum + (s?.points ?? 0), 0);
  const correct = scores.reduce((sum, s) => sum + (s?.correct ?? 0), 0);
  const penalty = scores.reduce((sum, s) => sum + (s?.penalty ?? 0), 0);
  const minimum = exam.passRule.minPerActivity;
  const passed = (attempt.sectionMark ?? 0) >= minimum;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('section.results.title')}</h1>
      {attempt.timedOut && (
        <div role="status" className="rounded border border-amber-300 bg-amber-50 p-3">
          <p className="font-semibold">{t('section.timeUp')}</p>
          <p className="text-sm">{t('section.timeUpHint')}</p>
        </div>
      )}
      <section className="space-y-1">
        <p className="text-4xl font-bold">{t('section.results.total', { points, max })}</p>
        <p>{t('section.results.breakdown', { correct, penalty })}</p>
        <p>
          {t('section.results.mark', { mark: formatMark(i18n.language, attempt.sectionMark ?? 0) })}
        </p>
        <p className={passed ? 'font-semibold text-green-700' : 'font-semibold text-red-700'}>
          {t(passed ? 'section.results.passed' : 'section.results.failed', { min: minimum })}
        </p>
      </section>
      {attempt.tasks.map((entry, i) => {
        const task = loaded.tasks.get(entry.taskId);
        if (!task || !entry.score) return null;
        return (
          <section key={entry.taskId} className="space-y-3">
            <h2 className="text-lg font-semibold">
              {t('section.taskOf', { n: i + 1, total: attempt.tasks.length })}: {task.title}
            </h2>
            <TaskReview task={task} score={entry.score} attempt={attempt} />
          </section>
        );
      })}
      {back}
    </div>
  );
}
