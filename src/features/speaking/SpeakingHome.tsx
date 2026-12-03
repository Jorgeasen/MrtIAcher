import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { pointsFor } from '../../domain/grading';
import { selectPracticeTask } from '../../domain/taskSelection';
import { ORAL_TASK_TYPES, type OralTaskType } from '../../domain/types';
import { useSpeech } from '../../speech/SpeechProvider';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';
import { Card } from '../../ui/Card';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { DiscardButton } from '../writing/WritingChrome';
import {
  composeSpeakingSection,
  oralRefs,
  oralSlots,
  speakingAttemptPath,
  speakingPracticePath,
  speakingSectionPrepMinutes,
  oralRef,
  speakingTaskSpec,
} from './speakingHelpers';

const RECENT_RESULTS = 5;
/** Every criterion is marked out of 10. */
const BAND_MAX = 10;

export function SpeakingHome() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const content = useContent();
  const { attempts } = useRepositories();
  const { settings } = useSettings();
  const { recordingSupported } = useSpeech();
  const level = settings.targetLevel;

  const [recent, setRecent] = useState<Attempt[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [inProgress, setInProgress] = useState<Attempt | undefined>();
  const [discardFailed, setDiscardFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      attempts.listRecent('speaking', RECENT_RESULTS),
      attempts.recentTaskIds('speaking'),
      attempts.getInProgress('speaking'),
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

  // Oral mediation lives in the mediation folder of the catalog but is practised here.
  const refs = oralRefs(content, level);
  const slots = oralSlots(level);
  const types = ORAL_TASK_TYPES.filter((type) => refs.some((r) => r.type === type));
  const sectionPossible = composeSpeakingSection(level, content, recentIds, () => 0) !== null;
  const missingSlots = slots
    .map((slot, i) => ({ slot, n: i + 1 }))
    .filter(({ slot }) => !refs.some((r) => r.slot === slot.id))
    .map(({ slot, n }) => t('activity.slotLabel', { n, type: t(`taskType.${slot.type}`) }));
  const sectionLabel = t('speaking.fullSection', {
    minutes: speakingSectionPrepMinutes(level),
  });

  function start(type?: OralTaskType) {
    const picked = selectPracticeTask(refs, type ? { type } : {}, recentIds, Math.random);
    if (picked) void navigate(speakingPracticePath(picked.id));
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

  function taskStatus(entry: Attempt['tasks'][number], a: Attempt): string {
    const task = oralRef(content, entry.taskId);
    const criteria = (task && speakingTaskSpec(a.level, task)?.rubric?.criteria) ?? [];
    const points = pointsFor(entry.grading, criteria);
    return points === undefined || criteria.length === 0
      ? t('speaking.recentPending')
      : t('speaking.recentPoints', { points, max: criteria.length * BAND_MAX });
  }

  function label(a: Attempt): string {
    const first = a.tasks[0];
    if (a.mode === 'task' && first) {
      return t('speaking.recentTask', {
        title: content.findRef(first.taskId)?.title ?? first.taskId,
        status: taskStatus(first, a),
      });
    }
    const pending = a.tasks.some((e) => taskStatus(e, a) === t('speaking.recentPending'));
    return t('speaking.recentSection', {
      status: pending ? t('speaking.recentPending') : t('speaking.recentMarked'),
    });
  }

  // «Continue» is the main action while something is in progress.
  const sectionVariant = inProgress ? 'secondary' : 'primary';

  return (
    <SkillFrame title={t('nav.speaking')} subtitle={t('speaking.level', { level })}>
      {!recordingSupported && (
        <p className="rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm">
          {t('speaking.recordingUnsupported')}
        </p>
      )}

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
              <Link to="/speaking/section" className={buttonClass(sectionVariant)}>
                {sectionLabel}
              </Link>
            ) : (
              <>
                <Button
                  variant={sectionVariant}
                  disabled
                  aria-describedby="speaking-section-reason"
                >
                  {sectionLabel}
                </Button>
                <p id="speaking-section-reason" className="text-sm text-ink/75">
                  {t('activity.fullSectionBlocked', { slots: missingSlots.join(', ') })}
                </p>
              </>
            )}
          </Card>
        </>
      )}

      <Card as="section" className="space-y-2">
        <h2 id="speaking-recent" className="text-lg font-extrabold">
          {t('activity.recent')}
        </h2>
        {recent.length === 0 ? (
          <p className="text-sm text-ink/75">{t('activity.noRecent')}</p>
        ) : (
          <ul aria-labelledby="speaking-recent" className="text-sm">
            {recent.map((a) => (
              <li key={a.id} className="border-t border-line py-2 first:border-t-0">
                <Link to={speakingAttemptPath(a.id)} className={LINK_CLASS}>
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
