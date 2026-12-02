import { useCallback, useEffect, useRef, useState } from 'react';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { submitWriting } from './writingHelpers';

export const AUTOSAVE_DELAY_MS = 1000;

/**
 * Keeps a writing attempt in memory and in storage. The text is saved 1000 ms after the last
 * keystroke and at once when the page is hidden or closed (and on unmount). The text always stays
 * in memory: a failed save only raises `saveFailed` and is retried with the next change or the
 * next `pagehide`. Saves run one after another, so an older save never overwrites a newer one.
 */
export function useWritingAttempt(initial: Attempt, onSubmitted: (attempt: Attempt) => void) {
  const { attempts } = useRepositories();
  const [attempt, setAttempt] = useState(initial);
  const latest = useRef(initial);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const submittingRef = useRef(false);
  const handedIn = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const write = useCallback(
    (next: Attempt): Promise<boolean> => {
      const run = queue.current
        .then(() => attempts.save(next))
        .then(
          () => true,
          (error: unknown) => {
            console.error('Could not save the writing attempt', error);
            return false;
          },
        );
      queue.current = run;
      return run;
    },
    [attempts],
  );

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (!dirty.current || handedIn.current || submittingRef.current) return;
    dirty.current = false;
    void write(latest.current).then((ok) => {
      if (ok) {
        setSaveFailed(false);
      } else {
        dirty.current = true;
        setSaveFailed(true);
      }
    });
  }, [write]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      flush();
    };
  }, [flush]);

  function schedule() {
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_DELAY_MS);
  }

  function setText(taskId: string, text: string) {
    if (submittingRef.current || handedIn.current) return;
    const current = latest.current;
    const next = {
      ...current,
      tasks: current.tasks.map((t) => (t.taskId === taskId ? { ...t, text } : t)),
    };
    latest.current = next;
    setAttempt(next);
    dirty.current = true;
    schedule();
  }

  /** Hands in what is written; on failure nothing changes and the text stays in memory. */
  async function submit(timedOut = false): Promise<void> {
    if (submittingRef.current || handedIn.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitFailed(false);
    clearTimeout(timer.current);
    timer.current = undefined;
    const done = submitWriting(latest.current, Date.now(), timedOut);
    if (await write(done)) {
      handedIn.current = true;
      dirty.current = false;
      latest.current = done;
      setAttempt(done);
      setSaveFailed(false);
      onSubmitted(done);
      return;
    }
    setSubmitFailed(true);
    submittingRef.current = false;
    setSubmitting(false);
    if (dirty.current) schedule();
  }

  return { attempt, setText, saveFailed, submit, submitting, submitFailed };
}
