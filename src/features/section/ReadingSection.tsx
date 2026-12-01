import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Attempt } from '../../data/attempts';
import { TaskView } from '../tasks/TaskView';
import { AnswerSaveWarning, ClockBadge, SubmitProblem } from './SectionChrome';
import type { SectionTask } from './sectionHelpers';
import { useSectionAttempt } from './useSectionAttempt';
import { useSectionClock } from './useSectionClock';

/** Reading: free navigation between the tasks during the activity time; manual or automatic submit. */
export function ReadingSection({
  initial,
  tasks,
  onFinished,
}: {
  initial: Attempt;
  tasks: SectionTask[];
  onFinished: (attempt: Attempt) => void;
}) {
  const { t } = useTranslation();
  const { attempt, submitting, answerSaveFailed, submitFailed, change, submit } = useSectionAttempt(
    initial,
    tasks,
    onFinished,
  );
  const clock = useSectionClock(attempt);
  const [index, setIndex] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const autoSubmitted = useRef(false);

  useEffect(() => {
    if (clock.expired && !autoSubmitted.current) {
      autoSubmitted.current = true;
      void submit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock.expired]);

  const current = tasks[index];
  const entry = attempt.tasks[index];
  if (!current || !entry) return null;
  const button = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">
          {t('section.taskOf', { n: index + 1, total: tasks.length })}
        </h1>
        <ClockBadge clock={clock} />
      </div>
      <h2 className="text-lg font-semibold">{current.task.title}</h2>
      <p>{current.task.instructions}</p>
      <TaskView
        key={current.task.id}
        task={current.task}
        taskSpec={current.spec}
        answers={entry.answers}
        onChange={(itemId, value) => change(current.task.id, itemId, value)}
        disabled={submitting}
      />
      <AnswerSaveWarning visible={answerSaveFailed} />
      <SubmitProblem
        visible={submitFailed}
        disabled={submitting}
        onRetry={() => void submit(clock.expired)}
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={button}
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          {t('section.previous')}
        </button>
        <button
          type="button"
          className={button}
          disabled={index === tasks.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          {t('section.next')}
        </button>
      </div>
      {confirming ? (
        <div className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3">
          <p>{t('section.confirm')}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={submitting}
              className="rounded bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-60"
              onClick={() => {
                setConfirming(false);
                void submit(clock.expired);
              }}
            >
              {t('section.confirmYes')}
            </button>
            <button type="button" className={button} onClick={() => setConfirming(false)}>
              {t('section.confirmNo')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={submitting}
          className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60"
          onClick={() => setConfirming(true)}
        >
          {t('section.submit')}
        </button>
      )}
    </div>
  );
}
