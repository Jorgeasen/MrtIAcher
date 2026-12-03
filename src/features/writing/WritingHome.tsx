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
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { DiscardButton } from './WritingChrome';
import {
  mediumQuery,
  writingAttemptPath,
  writingTaskSpec,
  type WritingMedium,
} from './writingHelpers';

const RECENT_RESULTS = 5;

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
      attempts.recentTaskIds('writing'),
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
      const writingTask = content.findRef(entry.taskId);
      const slot = writingTask && writingTaskSpec(a.level, writingTask.slot);
      return slot ? pointsFor(entry.grading, slot.rubric?.criteria ?? []) : undefined;
    });
    if (a.mode === 'task') {
      const first = a.tasks[0];
      const task = first && content.findRef(first.taskId);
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

  // «Continue» is the main action while something is in progress.
  const sectionVariant = inProgress ? 'secondary' : 'primary';

  return (
    <SkillFrame title={t('nav.writing')} subtitle={t('writing.level', { level })}>
      {inProgress && (
        <section
          aria-label={t('activity.inProgress')}
          className="space-y-3 rounded-xl border border-warning/30 bg-warning-soft p-4"
        >
          <p className="font-semibold">{t('activity.inProgress')}</p>
          <div className="flex flex-wrap items-start gap-2">
            <Link to={resumePath(inProgress)} className={buttonClass('primary', 'sm')}>
              {t('activity.continue')}
            </Link>
            <DiscardButton onConfirm={() => void discard()}>{t('activity.discard')}</DiscardButton>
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
          <p>{t('placeholder.comingSoon')}</p>
        </Card>
      ) : (
        <>
          <div className="space-y-1">
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={medium === 'paper'}
                onChange={(e) => setMedium(e.target.checked ? 'paper' : 'typed')}
                className="h-5 w-5"
              />
              {t('writing.paper')}
            </label>
            <p className="text-sm text-ink/75">{t('writing.paperHint')}</p>
          </div>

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
              <Link
                to={`/writing/section${mediumQuery(medium)}`}
                className={buttonClass(sectionVariant)}
              >
                {t('activity.fullSection', { minutes: spec.durationMinutes })}
              </Link>
            ) : (
              <>
                <Button variant={sectionVariant} disabled aria-describedby="writing-section-reason">
                  {t('activity.fullSection', { minutes: spec.durationMinutes })}
                </Button>
                <p id="writing-section-reason" className="text-sm text-ink/75">
                  {t('activity.fullSectionBlocked', { slots: missingSlots.join(', ') })}
                </p>
              </>
            )}
          </Card>
        </>
      )}

      <Card as="section" className="space-y-2">
        <h2 id="writing-recent" className="text-lg font-extrabold">
          {t('activity.recent')}
        </h2>
        {recent.length === 0 ? (
          <p className="text-sm text-ink/75">{t('activity.noRecent')}</p>
        ) : (
          <ul aria-labelledby="writing-recent" className="text-sm">
            {recent.map((a) => (
              <li key={a.id} className="border-t border-line py-2 first:border-t-0">
                <Link to={writingAttemptPath(a.id)} className={LINK_CLASS}>
                  {label(a)}
                </Link>{' '}
                <span className="text-ink/75">
                  · {new Date(a.finishedAt ?? a.startedAt).toLocaleDateString(i18n.language)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </SkillFrame>
  );
}
