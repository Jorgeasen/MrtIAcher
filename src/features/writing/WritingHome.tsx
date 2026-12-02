import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { getExamSpec } from '../../content/examSpecs';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { pointsFor, sectionMarkFromPoints } from '../../domain/grading';
import { composeSection, selectPracticeTask } from '../../domain/taskSelection';
import { WRITING_TASK_TYPES, type WritingTaskType } from '../../domain/types';
import { formatMark } from '../../ui/formatMark';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { DiscardButton } from './WritingChrome';
import {
  mediumQuery,
  writingAttemptPath,
  writingTaskSpec,
  type WritingMedium,
} from './writingHelpers';

const RECENT_RESULTS = 5;
const RECENT_TASKS = 10;

export function WritingHome() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const content = useContent();
  const { attempts } = useRepositories();
  const { settings } = useSettings();
  const level = settings.targetLevel;

  const [recent, setRecent] = useState<Attempt[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [inProgress, setInProgress] = useState<Attempt | undefined>();
  const [discardFailed, setDiscardFailed] = useState(false);
  const [medium, setMedium] = useState<WritingMedium>('typed');

  useEffect(() => {
    let active = true;
    void Promise.all([
      attempts.listRecent('writing', RECENT_RESULTS),
      attempts.recentTaskIds('writing', RECENT_TASKS),
      attempts.getInProgress('writing'),
    ]).then(([results, ids, current]) => {
      if (!active) return;
      setRecent(results);
      setRecentIds(ids);
      setInProgress(current);
    });
    return () => {
      active = false;
    };
  }, [attempts]);

  const refs = content.listRefs(level, 'writing');
  const spec = getExamSpec(level).activities.writing;
  const types = WRITING_TASK_TYPES.filter((type) => refs.some((r) => r.type === type));
  const sectionPossible =
    composeSection(
      spec.tasks.map((s) => s.id),
      refs,
      recentIds,
      () => 0,
    ) !== null;
  const missingSlots = spec.tasks
    .map((s, i) => ({ slot: s, n: i + 1 }))
    .filter(({ slot }) => !refs.some((r) => r.slot === slot.id))
    .map(({ slot, n }) => t('activity.slotLabel', { n, type: t(`taskType.${slot.type}`) }));

  function start(type?: WritingTaskType) {
    const picked = selectPracticeTask(refs, type ? { type } : {}, recentIds, Math.random);
    if (picked) void navigate(`/writing/practice/${picked.id}${mediumQuery(medium)}`);
  }

  async function discard() {
    if (!inProgress) return;
    setDiscardFailed(false);
    try {
      await attempts.save(abandoned(inProgress));
      setInProgress(undefined);
    } catch (error) {
      console.error('Could not discard the attempt', error);
      setDiscardFailed(true);
    }
  }

  function status(points: number | undefined, max: number): string {
    return points === undefined
      ? t('writing.recentPending')
      : t('writing.recentPoints', { points, max });
  }

  function label(a: Attempt): string {
    const exam = getExamSpec(a.level);
    const points = a.tasks.map((entry) => {
      const writingTask = content.getWriting(entry.taskId);
      const slot = writingTask && writingTaskSpec(a.level, writingTask.slot);
      return slot ? pointsFor(entry.grading, slot.rubric?.criteria ?? []) : undefined;
    });
    if (a.mode === 'task') {
      const first = a.tasks[0];
      const task = first && content.getWriting(first.taskId);
      const slot = task && writingTaskSpec(a.level, task.slot);
      return t('writing.recentTask', {
        title: task?.title ?? first?.taskId ?? '',
        status: status(points[0], slot?.maxScore ?? 0),
      });
    }
    const mark = sectionMarkFromPoints(points, exam.activities.writing.maxRawScore, exam.passRule);
    return t('writing.recentSection', {
      status:
        mark === 'pending'
          ? t('writing.recentPending')
          : t('writing.recentMark', { mark: formatMark(i18n.language, mark) }),
    });
  }

  const button = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100';

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">{t('nav.writing')}</h1>
        <p className="text-sm text-slate-600">{t('writing.level', { level })}</p>
      </div>

      {inProgress && (
        <section
          aria-label={t('activity.inProgress')}
          className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3"
        >
          <p className="font-medium">{t('activity.inProgress')}</p>
          <div className="flex flex-wrap gap-2">
            <Link to={resumePath(inProgress)} className={button}>
              {t('activity.continue')}
            </Link>
            <DiscardButton onConfirm={() => void discard()}>{t('activity.discard')}</DiscardButton>
          </div>
          {discardFailed && (
            <p role="alert" className="text-sm text-red-700">
              {t('activity.discardError')}
            </p>
          )}
        </section>
      )}

      {refs.length === 0 ? (
        <p className="text-slate-600">{t('placeholder.comingSoon')}</p>
      ) : (
        <>
          <div className="space-y-1">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={medium === 'paper'}
                onChange={(e) => setMedium(e.target.checked ? 'paper' : 'typed')}
                className="h-5 w-5"
              />
              {t('writing.paper')}
            </label>
            <p className="text-sm text-slate-600">{t('writing.paperHint')}</p>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('activity.practiseOne')}</h2>
            <div className="flex flex-wrap gap-2">
              {types.map((type) => (
                <button key={type} type="button" className={button} onClick={() => start(type)}>
                  {t(`taskType.${type}`)}
                </button>
              ))}
              <button type="button" className={button} onClick={() => start()}>
                {t('activity.surprise')}
              </button>
            </div>
          </section>

          <section className="space-y-2">
            {sectionPossible ? (
              <Link
                to={`/writing/section${mediumQuery(medium)}`}
                className={`${button} inline-block`}
              >
                {t('activity.fullSection', { minutes: spec.durationMinutes })}
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  aria-describedby="writing-section-reason"
                  className={`${button} cursor-not-allowed opacity-60`}
                >
                  {t('activity.fullSection', { minutes: spec.durationMinutes })}
                </button>
                <p id="writing-section-reason" className="text-sm text-slate-600">
                  {t('activity.fullSectionBlocked', { slots: missingSlots.join(', ') })}
                </p>
              </>
            )}
          </section>
        </>
      )}

      <section className="space-y-2">
        <h2 id="writing-recent" className="text-lg font-semibold">
          {t('activity.recent')}
        </h2>
        {recent.length === 0 ? (
          <p className="text-sm text-slate-600">{t('activity.noRecent')}</p>
        ) : (
          <ul aria-labelledby="writing-recent" className="space-y-1 text-sm">
            {recent.map((a) => (
              <li key={a.id}>
                <Link to={writingAttemptPath(a.id)} className="text-indigo-700 underline">
                  {label(a)}
                </Link>{' '}
                · {new Date(a.finishedAt ?? a.startedAt).toLocaleDateString(i18n.language)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
