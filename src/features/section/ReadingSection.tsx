import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Attempt } from '../../data/attempts';
import { Button } from '../../ui/Button';
import { PageHeader, type HeaderSkill } from '../../ui/PageHeader';
import { taskChips } from '../tasks/taskHeader';
import { TaskView } from '../tasks/TaskView';
import { AnswerSaveWarning, ClockBadge, SubmitProblem } from './SectionChrome';
import type { SectionTask } from './sectionHelpers';
import { useSectionAttempt } from './useSectionAttempt';
import { useSectionClock } from './useSectionClock';

/** Reading: free navigation between the tasks during the activity time; manual or automatic submit. */
export function ReadingSection({
  initial,
  tasks,
  skill,
  onFinished,
}: {
  initial: Attempt;
  tasks: SectionTask[];
  /** The header's strip: the skill's colour, or cobalt in a mock exam. */
  skill: HeaderSkill;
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

  return (
    <div>
      <PageHeader
        variant="compact"
        skill={skill}
        crumb={t('section.crumb', {
          activity: t('nav.reading'),
          n: index + 1,
          total: tasks.length,
        })}
        title={current.task.title}
        subtitle={<ClockBadge clock={clock} />}
        chips={taskChips(current.task, t)}
      />
      <div className="space-y-4">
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
          <Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            {t('section.previous')}
          </Button>
          <Button
            variant="secondary"
            disabled={index === tasks.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            {t('section.next')}
          </Button>
        </div>
        {confirming ? (
          <div className="space-y-3 rounded-xl border border-warning/30 bg-warning-soft p-4">
            <p className="font-semibold">{t('section.confirm')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={submitting}
                onClick={() => {
                  setConfirming(false);
                  void submit(clock.expired);
                }}
              >
                {t('section.confirmYes')}
              </Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                {t('section.confirmNo')}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            disabled={submitting}
            className="w-full sm:w-auto"
            onClick={() => setConfirming(true)}
          >
            {t('section.submit')}
          </Button>
        )}
      </div>
    </div>
  );
}
