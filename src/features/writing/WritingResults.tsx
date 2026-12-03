import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { getExamSpec } from '../../content/examSpecs';
import type { Attempt } from '../../data/attempts';
import { pointsFor, sectionMarkFromPoints } from '../../domain/grading';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { MarkBar } from '../../ui/MarkBar';
import type { GradingTask } from '../grading/gradingHelpers';
import { BandList } from '../grading/PasteMarks';

/**
 * Bands per criterion, /40 per task and /20 of written mediation; in a section, also the mark out of
 * 10 and whether it reaches the minimum. Any task without marks makes the section "Pending".
 */
export function WritingResults({ attempt, tasks }: { attempt: Attempt; tasks: GradingTask[] }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const exam = getExamSpec(attempt.level);
  const number = (n: number) => formatMark(i18n.language, n);

  const rows = tasks.map((task) => {
    const grading = attempt.tasks.find((e) => e.taskId === task.taskId)?.grading;
    const graded = grading?.status === 'graded' ? grading : undefined;
    return { task, grading: graded, own: pointsFor(graded, task.own) };
  });
  const mark =
    attempt.mode === 'section'
      ? sectionMarkFromPoints(
          rows.map((r) => r.own),
          exam.activities.writing.maxRawScore,
          exam.passRule,
        )
      : undefined;
  const min = exam.passRule.minPerActivity;

  return (
    <div className="space-y-4">
      {rows.map(({ task, grading, own }, i) => {
        const headingId = `${id}-task-${i}`;
        const mediation =
          task.mediation.length > 0 ? pointsFor(grading, task.mediation) : undefined;
        return (
          <Card as="section" key={task.taskId} aria-labelledby={headingId} className="space-y-2">
            <h2 id={headingId} className="text-lg leading-snug font-extrabold">
              {task.title}
            </h2>
            {!grading || own === undefined ? (
              <p className="text-ink/75">{t('writing.grading.pending')}</p>
            ) : (
              <>
                <BandList criteria={[...task.own, ...task.mediation]} marks={grading.marks} />
                <p className="font-extrabold">
                  {t('writing.grading.total', { points: number(own), max: task.ownMax })}
                </p>
                {task.mediation.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {mediation === undefined
                        ? t('writing.grading.pending')
                        : t('writing.grading.mediation', {
                            points: number(mediation),
                            max: task.mediationMax,
                          })}
                    </p>
                    <p className="text-sm text-ink/75">{t('writing.grading.mediationPending')}</p>
                  </div>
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
      {mark !== undefined && (
        <Card elevated className="space-y-2">
          {mark === 'pending' ? (
            <>
              <p className="text-lg font-extrabold">{t('writing.grading.sectionPending')}</p>
              <MarkBar mark="pending" min={min} />
            </>
          ) : (
            <>
              <p className="text-lg font-extrabold">
                {t('writing.grading.sectionMark', { mark: number(mark) })}
              </p>
              <MarkBar mark={mark} min={min} />
              <p className={`font-extrabold ${mark >= min ? 'text-success' : 'text-danger'}`}>
                {mark >= min
                  ? t('writing.grading.passed', { min: number(min) })
                  : t('writing.grading.failed', { min: number(min) })}
              </p>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
