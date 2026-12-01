import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { getExamSpec } from '../../content/examSpecs';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { composeSection, selectPracticeTask } from '../../domain/taskSelection';
import {
  OBJECTIVE_TASK_TYPES,
  type ObjectiveActivity,
  type ObjectiveTaskType,
} from '../../domain/types';
import { formatMark } from '../../ui/formatMark';
import { resultsPath } from '../section/sectionHelpers';
import { abandoned, resumePath, reviewPath } from '../practice/attemptHelpers';

const RECENT_RESULTS = 5;
const RECENT_TASKS = 10;

export function ActivityHome({ activity }: { activity: ObjectiveActivity }) {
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

  useEffect(() => {
    let active = true;
    void Promise.all([
      attempts.listRecent(activity, RECENT_RESULTS),
      attempts.recentTaskIds(activity, RECENT_TASKS),
      attempts.getInProgress(activity),
    ]).then(([results, ids, current]) => {
      if (!active) return;
      setRecent(results);
      setRecentIds(ids);
      setInProgress(current);
    });
    return () => {
      active = false;
    };
  }, [attempts, activity]);

  const refs = content.listRefs(level, activity);
  const spec = getExamSpec(level).activities[activity];
  const slots = spec.tasks.map((s) => s.id);
  const types = OBJECTIVE_TASK_TYPES.filter((type) => refs.some((r) => r.type === type));
  const sectionPossible = composeSection(slots, refs, recentIds, () => 0) !== null;
  const missingSlots = spec.tasks
    .map((s, i) => ({ slot: s, n: i + 1 }))
    .filter(({ slot }) => !refs.some((r) => r.slot === slot.id))
    .map(({ slot, n }) => t('activity.slotLabel', { n, type: t(`taskType.${slot.type}`) }));

  function start(type?: ObjectiveTaskType) {
    const picked = selectPracticeTask(refs, type ? { type } : {}, recentIds, Math.random);
    if (picked) void navigate(`/${activity}/practice/${picked.id}`);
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

  const button = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t(`nav.${activity}`)}</h1>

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
            <button type="button" className={button} onClick={() => void discard()}>
              {t('activity.discard')}
            </button>
          </div>
          {discardFailed && (
            <p role="alert" className="text-sm text-red-700">
              {t('activity.discardError')}
            </p>
          )}
        </section>
      )}

      {refs.length === 0 ? (
        <p>{t('activity.noContent', { level })}</p>
      ) : (
        <>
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
              <Link to={`/${activity}/section`} className={`${button} inline-block`}>
                {t('activity.fullSection', { minutes: spec.durationMinutes })}
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  aria-describedby="section-reason"
                  className={`${button} cursor-not-allowed opacity-60`}
                >
                  {t('activity.fullSection', { minutes: spec.durationMinutes })}
                </button>
                <p id="section-reason" className="text-sm text-slate-600">
                  {t('activity.fullSectionBlocked', { slots: missingSlots.join(', ') })}
                </p>
              </>
            )}
          </section>
        </>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('activity.recent')}</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-slate-600">{t('activity.noRecent')}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {recent.map((a) => {
              const first = a.tasks[0];
              const date = new Date(a.finishedAt ?? a.startedAt).toLocaleDateString(i18n.language);
              if (a.mode === 'task' && first) {
                const title = content.get(first.taskId)?.title ?? first.taskId;
                const label = first.score
                  ? t('activity.recentTask', {
                      title,
                      correct: first.score.correct,
                      max: first.score.maxPoints,
                    })
                  : title;
                return (
                  <li key={a.id}>
                    <Link to={reviewPath(a)} className="text-indigo-700 underline">
                      {label}
                    </Link>{' '}
                    · {date}
                  </li>
                );
              }
              return (
                <li key={a.id}>
                  <Link to={resultsPath(a)} className="text-indigo-700 underline">
                    {t('activity.recentSection', {
                      mark:
                        a.sectionMark === undefined
                          ? '-'
                          : formatMark(i18n.language, a.sectionMark),
                    })}
                  </Link>{' '}
                  · {date}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
