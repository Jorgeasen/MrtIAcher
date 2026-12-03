import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { getExamSpec } from '../../content/examSpecs';
import { useTaskContent } from '../../content/useTaskContent';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { buttonClass } from '../../ui/buttonClass';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { LoadError } from '../../ui/LoadError';
import { MarkBar } from '../../ui/MarkBar';
import { PageHeader } from '../../ui/PageHeader';
import { TaskReview } from '../tasks/TaskReview';

function isObjective(value: string | undefined): value is 'reading' | 'listening' {
  return value === 'reading' || value === 'listening';
}

function Frame({
  activity,
  children,
}: {
  activity: 'reading' | 'listening' | undefined;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <PageHeader
        variant="compact"
        title={t('section.results.title')}
        {...(activity ? { skill: activity, crumb: t(`nav.${activity}`) } : {})}
      />
      <div className="space-y-4">{children}</div>
    </div>
  );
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
    <Link to={`/${activity}`} className={buttonClass('secondary')}>
      {t('section.results.back')}
    </Link>
  ) : null;

  const skill = isObjective(activity) ? activity : undefined;
  if (attempt === undefined || loaded.status === 'loading') {
    return (
      <Frame activity={skill}>
        <p>{t('practice.loading')}</p>
      </Frame>
    );
  }
  if (loaded.status === 'error') {
    return (
      <Frame activity={skill}>
        <LoadError onRetry={loaded.retry} />
      </Frame>
    );
  }
  if (attempt === 'error' || attempt === null || attempt.mode !== 'section') {
    return (
      <Frame activity={skill}>
        <p>{t(attempt === 'error' ? 'practice.loadError' : 'practice.notFound')}</p>
        <div>{back}</div>
      </Frame>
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
    <Frame activity={skill}>
      {attempt.timedOut && (
        <div role="status" className="rounded-xl border border-warning/30 bg-warning-soft p-4">
          <p className="font-semibold">{t('section.timeUp')}</p>
          <p className="text-sm">{t('section.timeUpHint')}</p>
        </div>
      )}
      <Card as="section" elevated className="space-y-2">
        <p className="font-serif text-4xl">{t('section.results.total', { points, max })}</p>
        <p>{t('section.results.breakdown', { correct, penalty })}</p>
        <p>
          {t('section.results.mark', { mark: formatMark(i18n.language, attempt.sectionMark ?? 0) })}
        </p>
        <MarkBar mark={attempt.sectionMark ?? 0} min={minimum} />
        <p className={`font-extrabold ${passed ? 'text-success' : 'text-danger'}`}>
          {t(passed ? 'section.results.passed' : 'section.results.failed', { min: minimum })}
        </p>
      </Card>
      {attempt.tasks.map((entry, i) => {
        const task = loaded.tasks.get(entry.taskId);
        if (!task || !entry.score) return null;
        return (
          <section key={entry.taskId} className="space-y-3 pt-2">
            <h2 className="text-lg leading-snug font-extrabold">
              {t('section.taskOf', { n: i + 1, total: attempt.tasks.length })}: {task.title}
            </h2>
            <TaskReview task={task} score={entry.score} attempt={attempt} />
          </section>
        );
      })}
      <div>{back}</div>
    </Frame>
  );
}
