import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { getExamSpec } from '../../content/examSpecs';
import type { Attempt } from '../../data/attempts';
import { pointsFor, sectionMarkFromPoints } from '../../domain/grading';
import { formatMark } from '../../ui/formatMark';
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
          <section
            key={task.taskId}
            aria-labelledby={headingId}
            className="space-y-2 rounded border border-slate-200 p-3"
          >
            <h2 id={headingId} className="text-lg font-semibold">
              {task.title}
            </h2>
            {!grading || own === undefined ? (
              <p className="text-slate-600">{t('writing.grading.pending')}</p>
            ) : (
              <>
                <BandList criteria={[...task.own, ...task.mediation]} marks={grading.marks} />
                <p className="font-medium">
                  {t('writing.grading.total', { points: number(own), max: task.ownMax })}
                </p>
                {task.mediation.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-medium">
                      {mediation === undefined
                        ? t('writing.grading.pending')
                        : t('writing.grading.mediation', {
                            points: number(mediation),
                            max: task.mediationMax,
                          })}
                    </p>
                    <p className="text-sm text-slate-600">
                      {t('writing.grading.mediationPending')}
                    </p>
                  </div>
                )}
                {grading.feedback && (
                  <details className="rounded border border-slate-200 p-2">
                    <summary className="cursor-pointer font-medium">
                      {t('writing.grading.feedback')}
                    </summary>
                    <p className="mt-2 text-sm break-words whitespace-pre-wrap">
                      {grading.feedback}
                    </p>
                  </details>
                )}
              </>
            )}
          </section>
        );
      })}
      {mark !== undefined && (
        <div className="space-y-1 rounded border border-slate-300 bg-slate-50 p-3">
          {mark === 'pending' ? (
            <p className="text-lg font-semibold">{t('writing.grading.sectionPending')}</p>
          ) : (
            <>
              <p className="text-lg font-semibold">
                {t('writing.grading.sectionMark', { mark: number(mark) })}
              </p>
              <p className={mark >= min ? 'text-green-800' : 'text-red-700'}>
                {mark >= min
                  ? t('writing.grading.passed', { min: number(min) })
                  : t('writing.grading.failed', { min: number(min) })}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
