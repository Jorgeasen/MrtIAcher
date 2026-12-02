import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { getExamSpec } from '../../content/examSpecs';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { pointsFor } from '../../domain/grading';
import { composeSection, selectPracticeTask } from '../../domain/taskSelection';
import { ORAL_TASK_TYPES, type OralTaskType } from '../../domain/types';
import { useSpeech } from '../../speech/SpeechProvider';
import { abandoned, resumePath } from '../practice/attemptHelpers';
import { DiscardButton } from '../writing/WritingChrome';
import { speakingAttemptPath, speakingPracticePath, speakingTaskSpec } from './speakingHelpers';

const RECENT_RESULTS = 5;
const RECENT_TASKS = 10;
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
      attempts.recentTaskIds('speaking', RECENT_TASKS),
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
  const refs = [...content.listRefs(level, 'speaking'), ...content.listRefs(level, 'mediation')];
  const exam = getExamSpec(level);
  const slots = [
    ...exam.activities.speaking.tasks,
    ...exam.activities.mediation.tasks.filter((s) => s.type === 'oral-mediation'),
  ];
  const types = ORAL_TASK_TYPES.filter((type) => refs.some((r) => r.type === type));
  const sectionPossible =
    composeSection(
      slots.map((s) => s.id),
      refs,
      recentIds,
      () => 0,
    ) !== null;
  const missingSlots = slots
    .map((slot, i) => ({ slot, n: i + 1 }))
    .filter(({ slot }) => !refs.some((r) => r.slot === slot.id))
    .map(({ slot, n }) => t('activity.slotLabel', { n, type: t(`taskType.${slot.type}`) }));
  const sectionLabel = t('speaking.fullSection', {
    minutes: exam.activities.speaking.prepMinutes ?? 0,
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
    const task = content.getSpeaking(entry.taskId);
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
        title: content.getSpeaking(first.taskId)?.title ?? first.taskId,
        status: taskStatus(first, a),
      });
    }
    const pending = a.tasks.some((e) => taskStatus(e, a) === t('speaking.recentPending'));
    return t('speaking.recentSection', {
      status: pending ? t('speaking.recentPending') : t('speaking.recentMarked'),
    });
  }

  const button = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100';

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">{t('nav.speaking')}</h1>
        <p className="text-sm text-slate-600">{t('speaking.level', { level })}</p>
      </div>

      {!recordingSupported && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          {t('speaking.recordingUnsupported')}
        </p>
      )}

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
              <Link to="/speaking/section" className={`${button} inline-block`}>
                {sectionLabel}
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  aria-describedby="speaking-section-reason"
                  className={`${button} cursor-not-allowed opacity-60`}
                >
                  {sectionLabel}
                </button>
                <p id="speaking-section-reason" className="text-sm text-slate-600">
                  {t('activity.fullSectionBlocked', { slots: missingSlots.join(', ') })}
                </p>
              </>
            )}
          </section>
        </>
      )}

      <section className="space-y-2">
        <h2 id="speaking-recent" className="text-lg font-semibold">
          {t('activity.recent')}
        </h2>
        {recent.length === 0 ? (
          <p className="text-sm text-slate-600">{t('activity.noRecent')}</p>
        ) : (
          <ul aria-labelledby="speaking-recent" className="space-y-1 text-sm">
            {recent.map((a) => (
              <li key={a.id}>
                <Link to={speakingAttemptPath(a.id)} className="text-indigo-700 underline">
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
