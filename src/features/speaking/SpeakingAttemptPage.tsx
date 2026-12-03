import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import type { TaskLookup } from '../../content/contentCatalog';
import { getRubric } from '../../content/rubrics';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import type { Band } from '../../domain/grading';
import { Button } from '../../ui/Button';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
import { WithTasks } from '../../ui/WithTasks';
import { CopyPackage } from '../grading/CopyPackage';
import { ManualMarks } from '../grading/ManualMarks';
import { PasteMarks, type SaveGrading } from '../grading/PasteMarks';
import { resumePath } from '../practice/attemptHelpers';
import { SelfAssessment } from './SelfAssessment';
import {
  applySelfAssessment,
  applySpeakingMarks,
  speakingGradingTasks,
  type SpeakingGradingTask,
} from './speakingGrading';
import {
  PHONOLOGICAL_CONTROL,
  resolveSpeakingTasks,
  speakingPassText,
  speakingVoicePass,
} from './speakingHelpers';
import { SpeakingResults } from './SpeakingResults';

type Load =
  | { phase: 'loading' }
  | { phase: 'missing' }
  | { phase: 'error' }
  | { phase: 'ready'; attempt: Attempt };

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link to="/speaking" className={LINK_CLASS}>
      {t('speaking.grading.back')}
    </Link>
  );
}

/** The screen's frame: speaking's strip and, by default, «Speaking» as the title. */
function Frame({ title, children }: { title?: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <SkillFrame
      title={title ?? t('nav.speaking')}
      skill="speaking"
      {...(title ? { crumb: t('nav.speaking') } : {})}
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

/**
 * A finished speaking attempt (one task or a section): examiner pass, Claude's marks (pasted or by
 * hand), the phonological-control self-assessment and the results.
 */
export function SpeakingAttemptPage() {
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
        console.error('Could not load the speaking attempt', error);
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
  if (load.phase === 'missing' || load.attempt.activity !== 'speaking') {
    return <Message text={t('speaking.grading.notFound')} />;
  }
  const { attempt } = load;
  if (attempt.status === 'in-progress') {
    return (
      <Frame>
        <p>{t('speaking.grading.notFinished')}</p>
        <Link to={resumePath(attempt)} className={LINK_CLASS}>
          {t('activity.continue')}
        </Link>
      </Frame>
    );
  }
  if (attempt.status !== 'completed') return <Message text={t('speaking.grading.notFound')} />;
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

  const tasks = speakingGradingTasks(attempt, content);
  if (!tasks) return <Message text={t('speaking.grading.unavailable')} />;

  const criteriaOf = (taskId: string) => tasks.find((x) => x.taskId === taskId)?.criteria ?? [];

  /** Runs one change of the attempt after the previous ones and stores it; false on failure. */
  function update(change: (a: Attempt) => Attempt, taskIds: string[]): Promise<boolean> {
    const run = queue.current.then(async () => {
      try {
        const next = change(latest.current);
        await attempts.save(next);
        latest.current = next;
        setAttempt(next);
        setSavedThisRound((s) => new Set([...s, ...taskIds]));
        return true;
      } catch (error) {
        console.error('Could not save the marks', error);
        return false;
      }
    });
    queue.current = run;
    return run;
  }

  const save: SaveGrading = (entries, feedback) =>
    update(
      (current) => {
        const now = Date.now();
        return entries.reduce(
          (a, e) =>
            applySpeakingMarks(a, e.taskId, {
              marks: e.marks,
              ...(e.suggested ? { suggested: e.suggested } : {}),
              source: e.source,
              feedback,
              now,
              criteria: criteriaOf(e.taskId),
            }),
          current,
        );
      },
      entries.map((e) => e.taskId),
    );

  const selfAssess = (taskId: string, band: Band) =>
    update(
      (current) => applySelfAssessment(current, taskId, band, Date.now(), criteriaOf(taskId)),
      [taskId],
    );

  const allGraded = attempt.tasks.every((e) => e.grading?.status === 'graded');
  // Re-grading ends once every task has new marks (or with "Back to the results").
  const grading = regrading ? tasks.some((task) => !savedThisRound.has(task.taskId)) : !allGraded;
  const anyMarked = attempt.tasks.some((e) => Object.keys(e.grading?.marks ?? {}).length > 0);
  const others = (task: SpeakingGradingTask) =>
    task.criteria.filter((c) => !task.selfAssessed.includes(c));

  function startRegrade() {
    setSavedThisRound(new Set());
    setManualOpen(false);
    setRegrading(true);
  }

  if (!grading) {
    return (
      <Frame title={t('writing.grading.results')}>
        <SpeakingResults attempt={attempt} tasks={tasks} />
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
      <p>{t('speaking.grading.intro')}</p>
      <PassButtons attempt={attempt} content={content} />
      <PasteMarks
        tasks={tasks.map((task) => ({
          taskId: task.taskId,
          title: task.title,
          criteria: others(task),
          optionalCriteria: task.selfAssessed,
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
            const stored = attempt.tasks.find((e) => e.taskId === task.taskId)?.grading;
            return (
              <ManualMarks
                // A new save (pasted, manual or self-assessed) remounts the form with the stored bands.
                key={`${task.taskId}-${stored?.gradedAt ?? 'none'}`}
                title={task.title}
                criteria={others(task)}
                initial={stored?.marks}
                initialFeedback={stored?.feedback}
                withFeedback
                onSave={(marks, feedback) =>
                  save([{ taskId: task.taskId, marks, source: 'manual' }], feedback)
                }
              />
            );
          })}
      </section>
      {tasks
        .filter((task) => task.selfAssessed.includes(PHONOLOGICAL_CONTROL))
        .map((task) => {
          const stored = attempt.tasks.find((e) => e.taskId === task.taskId)?.grading;
          const chosen = stored?.selfAssessed?.includes(PHONOLOGICAL_CONTROL)
            ? stored.marks[PHONOLOGICAL_CONTROL]
            : undefined;
          const suggested = stored?.suggested?.[PHONOLOGICAL_CONTROL];
          return (
            <SelfAssessment
              key={`${task.taskId}-${stored?.gradedAt ?? 'none'}`}
              title={task.title}
              level={attempt.level}
              type={task.type}
              {...(task.recordingId !== undefined ? { recordingId: task.recordingId } : {})}
              {...(suggested !== undefined ? { suggested } : {})}
              {...(chosen !== undefined ? { current: chosen } : {})}
              onSave={(band) => selfAssess(task.taskId, band)}
            />
          );
        })}
      {regrading ? (
        <div>
          <Button variant="secondary" onClick={() => setRegrading(false)}>
            {t('writing.grading.cancelRegrade')}
          </Button>
        </div>
      ) : (
        anyMarked && (
          <section className="space-y-3">
            <h2 className="text-lg font-extrabold">{t('writing.grading.results')}</h2>
            <SpeakingResults attempt={attempt} tasks={tasks} />
          </section>
        )
      )}
      <div>
        <BackLink />
      </div>
    </Frame>
  );
}

/**
 * The examiner pass (voice) for the tasks of the attempt and, for a solo practice with a
 * transcript, the transcript package.
 */
function PassButtons({ attempt, content }: { attempt: Attempt; content: TaskLookup }) {
  const { t } = useTranslation();
  const rubric = getRubric(attempt.level);
  const resolved = resolveSpeakingTasks(attempt, content) ?? [];
  const voicePass = speakingVoicePass(attempt.level, resolved, rubric);
  if (voicePass === undefined) {
    return (
      <p className="text-sm text-warning">
        {t('speaking.rubricMissing', { level: attempt.level })}
      </p>
    );
  }
  const only = resolved.length === 1 ? resolved[0] : undefined;
  const transcript = attempt.tasks[0]?.transcript;
  const transcriptPackage =
    only && transcript !== undefined && only.task.type !== 'oral-dialogue'
      ? speakingPassText({
          level: attempt.level,
          task: only.task,
          taskSpec: only.spec,
          rubric,
          mode: 'transcript',
          transcript,
        })
      : undefined;
  return (
    <div className="space-y-3">
      {transcriptPackage !== undefined && (
        <div className="space-y-1">
          <p className="text-sm text-ink/75">{t('speaking.packageHint')}</p>
          <CopyPackage text={transcriptPackage} variant="secondary" />
        </div>
      )}
      <div className="space-y-1">
        <p className="text-sm text-ink/75">{t('speaking.passHint')}</p>
        <CopyPackage
          text={voicePass}
          label={t('speaking.copyPass')}
          boxLabel={t('speaking.passLabel')}
          variant="secondary"
        />
      </div>
    </div>
  );
}
