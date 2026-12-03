import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Attempt } from '../../data/attempts';
import { phaseAt, type Phase } from '../../domain/listeningTimeline';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { audioUrl } from '../listening/audioUrl';
import { hasUnlockSource, sharedAudio, unlockAudio } from '../listening/sharedAudio';
import { taskChips } from '../tasks/taskHeader';
import { TaskView } from '../tasks/TaskView';
import { AnswerSaveWarning, ClockBadge, SubmitProblem } from './SectionChrome';
import { guidedTimeline, type SectionTask } from './sectionHelpers';
import { useSectionAttempt } from './useSectionAttempt';
import { formatClock, useSectionClock } from './useSectionClock';

function recordingOf({ task }: SectionTask): string {
  return task.stimulus?.kind === 'audio'
    ? audioUrl(task.stimulus.audio, task.stimulus.scriptHash)
    : '';
}

/**
 * Guided listening: the app plays the recordings; the user has no audio controls. Every clock
 * tick, `phaseAt(elapsed)` decides the phase, so reopening the app resumes where the clock is.
 *
 * Browsers only allow audio after a user gesture. `audioUnlocked` says a click (Start section, or
 * Continue on the resume screen) already unlocked the shared audio element; without it a "Resume"
 * click is asked for. If `play()` is rejected later, the same button is shown again.
 */
export function ListeningSection({
  initial,
  tasks,
  audioUnlocked,
  onFinished,
}: {
  initial: Attempt;
  tasks: SectionTask[];
  audioUnlocked: boolean;
  onFinished: (attempt: Attempt) => void;
}) {
  const { t } = useTranslation();
  const { attempt, submitting, answerSaveFailed, submitFailed, change, submit } = useSectionAttempt(
    initial,
    tasks,
    onFinished,
  );
  const clock = useSectionClock(attempt);
  const [timeline] = useState(() => guidedTimeline(tasks));
  const [unlocked, setUnlocked] = useState(audioUnlocked);
  const [blocked, setBlocked] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const autoSubmitted = useRef(false);

  const position = phaseAt(timeline, clock.elapsedMs / 1000);
  const phase: Phase | undefined = 'done' in position ? undefined : position.phase;
  const offset = 'done' in position ? 0 : position.offsetSeconds;
  const offsetRef = useRef(offset);
  useEffect(() => {
    offsetRef.current = offset;
  });
  const finished = 'done' in position || clock.expired;
  const taskIndex = phase?.taskIndex ?? tasks.length - 1;
  const playKey = phase?.kind === 'play' ? `${phase.taskIndex}:${phase.playNumber}` : null;
  const src = tasks[taskIndex] ? recordingOf(tasks[taskIndex]) : '';
  const active = unlocked && !submitting && !finished;

  const activeRef = useRef(active);
  const playKeyRef = useRef(playKey);
  useEffect(() => {
    activeRef.current = active;
    playKeyRef.current = playKey;
  });
  // Set when the element pauses on its own (call, notification, iOS) during a play phase.
  const externallyPaused = useRef(false);

  function playFromOffset(offset = offsetRef.current) {
    externallyPaused.current = false;
    const el = sharedAudio();
    el.currentTime = offset;
    Promise.resolve(el.play()).then(
      () => setBlocked(false),
      (error: unknown) => {
        // AbortError: a pause() or a new source interrupted this play(); not a blocked playback.
        if (!(error instanceof DOMException && error.name === 'AbortError')) setBlocked(true);
      },
    );
  }

  useEffect(() => {
    const el = sharedAudio();
    el.preload = 'auto';
    el.onerror = () => setAudioFailed(true);
    return () => {
      el.onerror = null;
      el.pause();
    };
  }, []);

  useEffect(() => {
    const el = sharedAudio();
    if (src && el.getAttribute('src') !== src) el.setAttribute('src', src);
    // `unlocked`: the Resume click's unlock leaves a silent source behind.
  }, [src, unlocked]);

  useEffect(() => {
    if (active && playKey !== null) playFromOffset();
    else sharedAudio().pause();
    // The offset is read from a ref: only entering or leaving a play phase moves the audio.
  }, [active, playKey]);

  useEffect(() => {
    const el = sharedAudio();
    const onPause = () => {
      // Our own pause() runs when leaving a play phase: by then the refs no longer say "play".
      // The unlock's pause() event arrives asynchronously, maybe inside a play phase: ignore it,
      // and any pause event that arrives once the element is already playing again.
      if (hasUnlockSource(el) || !el.paused) return;
      if (activeRef.current && playKeyRef.current !== null && !el.ended) {
        externallyPaused.current = true;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible' || !externallyPaused.current) return;
      if (!activeRef.current || playKeyRef.current === null) return;
      // Where the clock is now (no tick may have happened while the page was hidden).
      const now = phaseAt(timeline, (Date.now() - attempt.startedAt) / 1000);
      if ('done' in now || now.phase.kind !== 'play') return;
      if (`${now.phase.taskIndex}:${now.phase.playNumber}` !== playKeyRef.current) return;
      playFromOffset(now.offsetSeconds);
    };
    el.addEventListener('pause', onPause);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      el.removeEventListener('pause', onPause);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [timeline, attempt.startedAt]);

  // Next clock tick after an external pause: put the audio back where the clock is.
  useEffect(() => {
    if (!externallyPaused.current || !active || playKey === null) return;
    if (document.visibilityState === 'hidden') return;
    playFromOffset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock.elapsedMs]);

  useEffect(() => {
    if (finished && !autoSubmitted.current) {
      autoSubmitted.current = true;
      void submit(clock.expired);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const started = tasks.slice(0, taskIndex + 1);

  return (
    <div className="space-y-4">
      {/* Stays on screen while the tasks scroll; below the status bar (safe-area inset). */}
      <div className="sticky top-[env(safe-area-inset-top)] z-10 space-y-2 rounded-xl border border-line bg-surface px-3 py-2 shadow-card">
        <ClockBadge clock={clock} />
        {phase && (
          <p className="flex flex-wrap items-baseline gap-2">
            <span className="font-semibold">
              {phase.kind === 'play'
                ? t('section.phase.play', {
                    n: phase.playNumber,
                    total: tasks[taskIndex]?.spec.playCount ?? 1,
                  })
                : t(`section.phase.${phase.kind}`)}
            </span>
            <span className="text-lg font-extrabold tabular-nums">
              {formatClock((phase.endsAt - clock.elapsedMs / 1000) * 1000)}
            </span>
          </p>
        )}
        {!unlocked && (
          <div className="space-y-1">
            <Button
              size="sm"
              onClick={() => {
                unlockAudio();
                setUnlocked(true);
              }}
            >
              {t('section.resume')}
            </Button>
            <p className="text-sm">{t('section.resumeHintReopened')}</p>
          </div>
        )}
        {unlocked && blocked && playKey !== null && (
          <div className="space-y-1">
            <Button size="sm" onClick={() => playFromOffset()}>
              {t('section.resume')}
            </Button>
            <p className="text-sm">{t('section.resumeHint')}</p>
          </div>
        )}
        {audioFailed && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t('section.audioError')}
          </p>
        )}
      </div>
      {started.map(({ task, spec }, i) => (
        <section key={task.id} className="space-y-3">
          <div className="space-y-1.5">
            <h2 className="text-lg leading-snug font-extrabold">
              {t('section.taskOf', { n: i + 1, total: tasks.length })}: {task.title}
            </h2>
            <ul className="flex flex-wrap gap-1.5">
              {taskChips(task, t).map((chip, j) => (
                <li key={`${j}:${chip}`}>
                  <Chip>{chip}</Chip>
                </li>
              ))}
            </ul>
          </div>
          <p>{task.instructions}</p>
          <TaskView
            task={task}
            taskSpec={spec}
            answers={attempt.tasks[i]?.answers ?? {}}
            onChange={(itemId, value) => change(task.id, itemId, value)}
            disabled={submitting}
          />
        </section>
      ))}
      <AnswerSaveWarning visible={answerSaveFailed} />
      <SubmitProblem
        visible={submitFailed}
        disabled={submitting}
        onRetry={() => void submit(clock.expired)}
      />
    </div>
  );
}
