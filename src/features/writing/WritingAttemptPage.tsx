import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import type { TaskLookup } from '../../content/contentCatalog';
import { gradedCriteria } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import { getRubric } from '../../content/rubrics';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { Button } from '../../ui/Button';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
import { WithTasks } from '../../ui/WithTasks';
import { buildWritingPackage } from '../../prompts/writingPackage';
import { resumePath } from '../practice/attemptHelpers';
import { CopyPackage } from '../grading/CopyPackage';
import { applyGrading, gradingTasks } from '../grading/gradingHelpers';
import { ManualMarks } from '../grading/ManualMarks';
import { PasteMarks, type SaveGrading } from '../grading/PasteMarks';
import { WritingResults } from './WritingResults';
import { resolveWritingTasks, type WritingSectionTask } from './writingHelpers';

type Load =
  | { phase: 'loading' }
  | { phase: 'missing' }
  | { phase: 'error' }
  | { phase: 'ready'; attempt: Attempt };

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link to="/writing" className={LINK_CLASS}>
      {t('writing.grading.back')}
    </Link>
  );
}

/** The screen's frame: writing's strip and, by default, «Writing» as the title. */
function Frame({ title, children }: { title?: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <SkillFrame
      title={title ?? t('nav.writing')}
      skill="writing"
      {...(title ? { crumb: t('nav.writing') } : {})}
    >
      {children}
    </SkillFrame>
  );
}

function Message({ text }: { text: string }) {
  return (
    <Frame>
      <p>{text}</p>
      <BackLink />
    </Frame>
  );
}

/** A handed-in writing attempt: correction package, marks (pasted or by hand) and results. */
export function WritingAttemptPage() {
  const { t } = useTranslation();
  const { attemptId } = useParams();
  const { attempts } = useRepositories();
  const [load, setLoad] = useState<Load>({ phase: 'loading' });

  useEffect(() => {
    let active = true;
    const request = attemptId ? attempts.get(attemptId) : Promise.resolve(undefined);
    request.then(
      (attempt) => {
        if (active) setLoad(attempt ? { phase: 'ready', attempt } : { phase: 'missing' });
      },
      (error: unknown) => {
        console.error('Could not load the writing attempt', error);
        if (active) setLoad({ phase: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [attempts, attemptId]);

  if (load.phase === 'loading') {
    return (
      <Frame>
        <p>{t('practice.loading')}</p>
      </Frame>
    );
  }
  if (load.phase === 'error') return <Message text={t('practice.loadError')} />;
  if (load.phase === 'missing' || load.attempt.activity !== 'writing') {
    return <Message text={t('writing.grading.notFound')} />;
  }
  const { attempt } = load;
  if (attempt.status === 'in-progress') {
    return (
      <Frame>
        <p>{t('writing.grading.notHandedIn')}</p>
        <Link to={resumePath(attempt)} className={LINK_CLASS}>
          {t('activity.continue')}
        </Link>
      </Frame>
    );
  }
  if (attempt.status !== 'completed') return <Message text={t('writing.grading.notFound')} />;
  return (
    <WithTasks
      ids={attempt.tasks.map((task) => task.taskId)}
      frame={(node) => <Frame>{node}</Frame>}
    >
      {(tasks) => <AttemptGrading key={attempt.id} initial={attempt} content={tasks} />}
    </WithTasks>
  );
}

function AttemptGrading({ initial, content }: { initial: Attempt; content: TaskLookup }) {
  const { t } = useTranslation();
  const { attempts } = useRepositories();
  const [attempt, setAttempt] = useState(initial);
  // Saves run one after another and each builds on the attempt the previous one stored, so a save
  // started while another is in flight never undoes it.
  const latest = useRef(initial);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [regrading, setRegrading] = useState(false);
  const [savedThisRound, setSavedThisRound] = useState<ReadonlySet<string>>(new Set());
  const [manualOpen, setManualOpen] = useState(false);

  const resolved = resolveWritingTasks(attempt, content);
  if (!resolved) return <Message text={t('writing.grading.unavailable')} />;
  const exam = getExamSpec(attempt.level);
  const tasks = gradingTasks(
    exam,
    resolved.map(({ task, spec }) => ({ id: task.id, title: task.title, spec })),
  );

  const criteriaOf = (taskId: string) => {
    const task = tasks.find((x) => x.taskId === taskId);
    return task ? [...task.own, ...task.mediation] : [];
  };

  const save: SaveGrading = (entries, feedback) => {
    const run = queue.current.then(async () => {
      try {
        const now = Date.now();
        const next = entries.reduce(
          (a, e) =>
            applyGrading(a, e.taskId, e.marks, e.source, feedback, now, criteriaOf(e.taskId)),
          latest.current,
        );
        await attempts.save(next);
        latest.current = next;
        setAttempt(next);
        setSavedThisRound((s) => new Set([...s, ...entries.map((e) => e.taskId)]));
        return true;
      } catch (error) {
        console.error('Could not save the marks', error);
        return false;
      }
    });
    queue.current = run;
    return run;
  };

  const allGraded = attempt.tasks.every((e) => e.grading?.status === 'graded');
  // Re-grading ends once every task has new marks (or with "Back to the results").
  const grading = regrading ? tasks.some((task) => !savedThisRound.has(task.taskId)) : !allGraded;
  const anyGraded = attempt.tasks.some((e) => e.grading?.status === 'graded');

  function startRegrade() {
    setSavedThisRound(new Set());
    setManualOpen(false);
    setRegrading(true);
  }

  if (!grading) {
    return (
      <Frame title={t('writing.grading.results')}>
        <WritingResults attempt={attempt} tasks={tasks} />
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={startRegrade}>
            {t('writing.grading.regrade')}
          </Button>
          <BackLink />
        </div>
      </Frame>
    );
  }

  return (
    <Frame>
      <p>{t('writing.grading.intro')}</p>
      {attempt.tasks.some((entry) => entry.medium === 'paper') && (
        <p className="text-sm text-ink/75">{t('writing.grading.paperPhotoHint')}</p>
      )}
      <PackageButton attempt={attempt} resolved={resolved} />
      <PasteMarks
        tasks={tasks.map((task) => ({
          taskId: task.taskId,
          title: task.title,
          criteria: [...task.own, ...task.mediation],
        }))}
        onSave={save}
      />
      <section className="space-y-3">
        <Button
          variant="secondary"
          aria-expanded={manualOpen}
          onClick={() => setManualOpen((open) => !open)}
        >
          {t('writing.grading.manual')}
        </Button>
        {manualOpen &&
          tasks.map((task) => {
            const grading = attempt.tasks.find((e) => e.taskId === task.taskId)?.grading;
            return (
              <ManualMarks
                // A new save (pasted or manual) remounts the form with the stored bands.
                key={`${task.taskId}-${grading?.gradedAt ?? 'none'}`}
                title={task.title}
                criteria={[...task.own, ...task.mediation]}
                initial={grading?.marks}
                initialFeedback={grading?.feedback}
                withFeedback
                onSave={(marks, feedback) =>
                  save([{ taskId: task.taskId, marks, source: 'manual' }], feedback)
                }
              />
            );
          })}
      </section>
      {regrading ? (
        <div>
          <Button variant="secondary" onClick={() => setRegrading(false)}>
            {t('writing.grading.cancelRegrade')}
          </Button>
        </div>
      ) : (
        anyGraded && (
          <section className="space-y-3">
            <h2 className="text-lg font-extrabold">{t('writing.grading.results')}</h2>
            <WritingResults attempt={attempt} tasks={tasks} />
          </section>
        )
      )}
      <div>
        <BackLink />
      </div>
    </Frame>
  );
}

function PackageButton({
  attempt,
  resolved,
}: {
  attempt: Attempt;
  resolved: WritingSectionTask[];
}) {
  const { t } = useTranslation();
  const rubric = getRubric(attempt.level);
  if (!rubric) {
    return (
      <p className="font-semibold text-warning">
        {t('writing.grading.noRubric', { level: attempt.level })}
      </p>
    );
  }
  const exam = getExamSpec(attempt.level);
  const text = buildWritingPackage({
    level: attempt.level,
    rubric,
    tasks: resolved.map(({ task, spec }, i) => {
      const entry = attempt.tasks[i];
      return {
        content: task,
        taskSpec: spec,
        criteria: gradedCriteria(exam, spec),
        text: entry?.text ?? '',
        medium: entry?.medium ?? 'typed',
      };
    }),
  });
  return <CopyPackage text={text} variant="secondary" />;
}
