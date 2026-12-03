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
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { PageHeader } from '../../ui/PageHeader';
import { resultsPath } from '../section/sectionHelpers';
import { abandoned, resumePath, reviewPath } from '../practice/attemptHelpers';

const RECENT_RESULTS = 5;
const LINK = 'font-semibold text-cobalt underline underline-offset-2';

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
      attempts.recentTaskIds(activity),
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

  return (
    <div>
      <PageHeader variant="compact" title={t(`nav.${activity}`)} />
      <div className="space-y-4">
        {inProgress && (
          <section
            aria-label={t('activity.inProgress')}
            className="space-y-3 rounded-xl border border-warning/30 bg-warning-soft p-4"
          >
            <p className="font-semibold">{t('activity.inProgress')}</p>
            <div className="flex flex-wrap gap-2">
              <Link to={resumePath(inProgress)} className={buttonClass('primary', 'sm')}>
                {t('activity.continue')}
              </Link>
              <Button variant="secondary" size="sm" onClick={() => void discard()}>
                {t('activity.discard')}
              </Button>
            </div>
            {discardFailed && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {t('activity.discardError')}
              </p>
            )}
          </section>
        )}

        {refs.length === 0 ? (
          <Card>
            <p>{t('activity.noContent', { level })}</p>
          </Card>
        ) : (
          <>
            <Card as="section" className="space-y-3">
              <h2 className="text-lg font-extrabold">{t('activity.practiseOne')}</h2>
              <div className="flex flex-wrap gap-2">
                {types.map((type) => (
                  <Button key={type} variant="secondary" size="sm" onClick={() => start(type)}>
                    {t(`taskType.${type}`)}
                  </Button>
                ))}
                <Button variant="secondary" size="sm" onClick={() => start()}>
                  {t('activity.surprise')}
                </Button>
              </div>
            </Card>

            <Card as="section" className="space-y-2">
              {sectionPossible ? (
                <Link to={`/${activity}/section`} className={buttonClass('primary')}>
                  {t('activity.fullSection', { minutes: spec.durationMinutes })}
                </Link>
              ) : (
                <>
                  <Button disabled aria-describedby="section-reason">
                    {t('activity.fullSection', { minutes: spec.durationMinutes })}
                  </Button>
                  <p id="section-reason" className="text-sm text-ink/75">
                    {t('activity.fullSectionBlocked', { slots: missingSlots.join(', ') })}
                  </p>
                </>
              )}
            </Card>
          </>
        )}

        <Card as="section" className="space-y-2">
          <h2 className="text-lg font-extrabold">{t('activity.recent')}</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-ink/75">{t('activity.noRecent')}</p>
          ) : (
            <ul className="text-sm">
              {recent.map((a) => {
                const first = a.tasks[0];
                const date = new Date(a.finishedAt ?? a.startedAt).toLocaleDateString(
                  i18n.language,
                );
                let link;
                if (a.mode === 'task' && first) {
                  const title = content.findRef(first.taskId)?.title ?? first.taskId;
                  const label = first.score
                    ? t('activity.recentTask', {
                        title,
                        correct: first.score.correct,
                        max: first.score.maxPoints,
                      })
                    : title;
                  link = (
                    <Link to={reviewPath(a)} className={LINK}>
                      {label}
                    </Link>
                  );
                } else {
                  link = (
                    <Link to={resultsPath(a)} className={LINK}>
                      {t('activity.recentSection', {
                        mark:
                          a.sectionMark === undefined
                            ? '-'
                            : formatMark(i18n.language, a.sectionMark),
                      })}
                    </Link>
                  );
                }
                return (
                  <li key={a.id} className="border-t border-line py-2 first:border-t-0">
                    {link} <span className="text-ink/75">· {date}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
