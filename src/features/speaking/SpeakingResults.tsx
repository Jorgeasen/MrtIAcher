import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useContent } from '../../content/ContentProvider';
import { getExamSpec } from '../../content/examSpecs';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { pointsFor, type ExternalGrading } from '../../domain/grading';
import { latestMediation } from '../../domain/progress/marks';
import {
  SPEAKING_MARKERS,
  SPEAKING_SECTION_MAX,
  speakingSectionMark,
} from '../../domain/speakingScore';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { MarkBar } from '../../ui/MarkBar';
import { BandList } from '../grading/PasteMarks';
import { MEDIATION_PART_MAX, MediationMark } from '../mediation/MediationMark';
import { buildMarkContext } from '../progress/markContext';
import { gradedPoints, type SpeakingGradingTask } from './speakingGrading';

/** Every criterion is marked out of 10. */
const BAND_MAX = 10;
/** Writing attempts read to find the latest graded written mediation. */
const WRITTEN_LOOKBACK = 100;

/**
 * Bands per criterion (phonological control flagged as self-assessed); monologue and dialogue /50
 * and counted twice /100, oral mediation /20. With monologue and dialogue, speaking /200 and its
 * mark; with oral mediation, the orientative mediation mark with the latest written mediation.
 * Any missing part makes its mark "Pending".
 */
export function SpeakingResults({
  attempt,
  tasks,
}: {
  attempt: Attempt;
  tasks: SpeakingGradingTask[];
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const exam = getExamSpec(attempt.level);
  const number = (n: number) => formatMark(i18n.language, n);

  const rows = tasks.map((task) => {
    const grading = attempt.tasks.find((e) => e.taskId === task.taskId)?.grading;
    return { task, grading, points: gradedPoints(grading, task.criteria) };
  });
  const part = (type: SpeakingGradingTask['type']) => rows.find((r) => r.task.type === type);
  const monologue = part('oral-monologue');
  const dialogue = part('oral-dialogue');
  const mediation = part('oral-mediation');
  const speakingMark =
    monologue && dialogue
      ? speakingSectionMark([monologue.points, dialogue.points], exam.passRule)
      : undefined;
  const min = exam.passRule.minPerActivity;

  return (
    <div className="space-y-4">
      {rows.map(({ task, grading, points }, i) => {
        const headingId = `${id}-task-${i}`;
        const max = task.criteria.length * BAND_MAX;
        return (
          <Card as="section" key={task.taskId} aria-labelledby={headingId} className="space-y-2">
            <h2 id={headingId} className="text-lg leading-snug font-extrabold">
              {task.title}
            </h2>
            {points === undefined || !grading ? (
              <>
                <p className="text-ink/75">{t('writing.grading.pending')}</p>
                {waitsForSelf(task, grading) && (
                  <p className="text-sm font-semibold text-warning">
                    {t('speaking.grading.pendingSelf')}
                  </p>
                )}
              </>
            ) : (
              <>
                <BandList
                  criteria={task.criteria.filter((c) => !isSelf(task, grading, c))}
                  marks={grading.marks}
                />
                <SelfAssessedList task={task} grading={grading} />
                {task.type === 'oral-mediation' ? (
                  <p className="font-extrabold">
                    {t('speaking.results.oralMediation', {
                      points: number(points),
                      max: MEDIATION_PART_MAX,
                    })}
                  </p>
                ) : (
                  <>
                    <p className="font-extrabold">
                      {t('writing.grading.total', { points: number(points), max })}
                    </p>
                    <p className="font-semibold">
                      {t('speaking.results.doubled', {
                        points: number(points * SPEAKING_MARKERS),
                        max: max * SPEAKING_MARKERS,
                      })}
                    </p>
                  </>
                )}
                {grading.feedback && (
                  <details className="rounded-lg bg-canvas p-3">
                    <summary className="cursor-pointer font-semibold">
                      {t('writing.grading.feedback')}
                    </summary>
                    <p className="mt-2 text-sm break-words whitespace-pre-wrap">
                      {grading.feedback}
                    </p>
                  </details>
                )}
              </>
            )}
          </Card>
        );
      })}

      {speakingMark !== undefined && monologue && dialogue && (
        <Card elevated className="space-y-2">
          {speakingMark === 'pending' ? (
            <>
              <p className="text-lg font-extrabold">{t('speaking.results.speakingPending')}</p>
              <MarkBar mark="pending" min={min} />
            </>
          ) : (
            <>
              <p>
                {t('speaking.results.speaking', {
                  points: number(
                    ((monologue.points ?? 0) + (dialogue.points ?? 0)) * SPEAKING_MARKERS,
                  ),
                  max: SPEAKING_SECTION_MAX,
                })}
              </p>
              <p className="text-lg font-extrabold">
                {t('speaking.results.speakingMark', { mark: number(speakingMark) })}
              </p>
              <MarkBar mark={speakingMark} min={min} />
              <p
                className={`font-extrabold ${speakingMark >= min ? 'text-success' : 'text-danger'}`}
              >
                {speakingMark >= min
                  ? t('writing.grading.passed', { min: number(min) })
                  : t('writing.grading.failed', { min: number(min) })}
              </p>
            </>
          )}
        </Card>
      )}

      {mediation && <CombinedMediation level={attempt.level} oral={mediation.points} />}
    </div>
  );
}

function isSelf(
  task: SpeakingGradingTask,
  grading: ExternalGrading,
  criterion: SpeakingGradingTask['criteria'][number],
): boolean {
  return task.selfAssessed.includes(criterion) && (grading.selfAssessed ?? []).includes(criterion);
}

/** Every criterion but the self-assessed ones has a band: only the learner's band is missing. */
function waitsForSelf(task: SpeakingGradingTask, grading: ExternalGrading | undefined): boolean {
  if (!grading || task.selfAssessed.length === 0) return false;
  const others = task.criteria.filter((c) => !task.selfAssessed.includes(c));
  return pointsFor(grading, others) !== undefined;
}

function SelfAssessedList({
  task,
  grading,
}: {
  task: SpeakingGradingTask;
  grading: ExternalGrading;
}) {
  const { t, i18n } = useTranslation();
  const criteria = task.criteria.filter((c) => isSelf(task, grading, c));
  if (criteria.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm">
      {criteria.map((criterion) => {
        const band = grading.marks[criterion];
        if (band === undefined) return null;
        return (
          <li key={criterion}>
            {t('speaking.results.selfAssessed', {
              criterion: t(`criteria.${criterion}`),
              band: formatMark(i18n.language, band),
            })}
          </li>
        );
      })}
    </ul>
  );
}

/** The orientative mediation mark of this oral mediation with the latest written one. */
function CombinedMediation({ level, oral }: { level: Attempt['level']; oral: number | undefined }) {
  const content = useContent();
  const { attempts } = useRepositories();
  const [written, setWritten] = useState<{ points: number | undefined } | undefined>();

  useEffect(() => {
    let active = true;
    attempts.listRecent('writing', WRITTEN_LOOKBACK).then(
      (list) => {
        if (active)
          setWritten({
            points: latestMediation(list, buildMarkContext(level, content)).written,
          });
      },
      (error: unknown) => {
        console.error('Could not load the written mediation', error);
        if (active) setWritten({ points: undefined });
      },
    );
    return () => {
      active = false;
    };
  }, [attempts, content, level]);

  if (!written) return null;
  return <MediationMark level={level} oral={oral} written={written.points} />;
}
