import { useRef, useState } from 'react';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { finalizeSection, type SectionTask } from './sectionHelpers';

/**
 * Keeps a section attempt in memory and in storage. Answers are saved as they change; `submit`
 * only reports success after the completed attempt reached storage, and a failed submit goes
 * back to the pre-submit snapshot so a later change cannot persist a `completed` attempt.
 */
export function useSectionAttempt(
  initial: Attempt,
  tasks: readonly SectionTask[],
  onFinished: (attempt: Attempt) => void,
) {
  const { attempts } = useRepositories();
  const [attempt, setAttempt] = useState(initial);
  const latest = useRef(initial);
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [answerSaveFailed, setAnswerSaveFailed] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);

  async function persist(next: Attempt, onResult: (failed: boolean) => void): Promise<boolean> {
    latest.current = next;
    setAttempt(next);
    try {
      await attempts.save(next);
      onResult(false);
      return true;
    } catch (error) {
      console.error('Could not save the attempt', error);
      onResult(true);
      return false;
    }
  }

  function change(taskId: string, itemId: string, value: string) {
    if (submittingRef.current) return;
    const current = latest.current;
    void persist(
      {
        ...current,
        tasks: current.tasks.map((t) =>
          t.taskId === taskId ? { ...t, answers: { ...t.answers, [itemId]: value } } : t,
        ),
      },
      setAnswerSaveFailed,
    );
  }

  async function submit(timedOut: boolean): Promise<void> {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    const before = latest.current;
    const done = finalizeSection(before, tasks, timedOut, Date.now());
    if (await persist(done, setSubmitFailed)) {
      onFinished(done);
      return;
    }
    latest.current = before;
    setAttempt(before);
    submittingRef.current = false;
    setSubmitting(false);
  }

  return { attempt, submitting, answerSaveFailed, submitFailed, change, submit };
}
