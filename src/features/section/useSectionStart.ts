import { useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { getExamSpec } from '../../content/examSpecs';
import type { TaskContent } from '../../content/taskContent';
import type { Attempt, AttemptActivity } from '../../data/attempts';
import type { Level } from '../../domain/types';
import { requestPersistentStorage } from '../../data/requestPersistentStorage';
import { useRepositories } from '../../data/RepositoryProvider';
import { composeSection } from '../../domain/taskSelection';
import { newSectionAttempt, unavailableRecordings } from './sectionHelpers';

export type StartProblem =
  { kind: 'noContent' } | { kind: 'audio'; titles: string[] } | { kind: 'error' };

/**
 * Composes the section, checks the recordings (listening) and creates the attempt. `prepare`
 * adjusts the new attempt before it is saved (writing: the typed/paper choice; a mock exam step:
 * its `mockExamId`). `level` overrides the target level (a mock exam keeps its own).
 */
export function useSectionStart(
  activity: AttemptActivity,
  onStarted: (a: Attempt) => void,
  level?: Level,
) {
  const content = useContent();
  const { attempts } = useRepositories();
  const { settings } = useSettings();
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<StartProblem | undefined>();

  async function start(prepare: (attempt: Attempt) => Attempt = (a) => a) {
    if (starting) return;
    setStarting(true);
    setProblem(undefined);
    try {
      const sectionLevel = level ?? settings.targetLevel;
      const slots = getExamSpec(sectionLevel).activities[activity].tasks.map((s) => s.id);
      const recent = await attempts.recentTaskIds(activity);
      const picked = composeSection(
        slots,
        content.listRefs(sectionLevel, activity),
        recent,
        Math.random,
      );
      if (!picked) {
        setProblem({ kind: 'noContent' });
        return;
      }
      const ids = picked.map((ref) => ref.id);
      if (activity === 'writing') {
        const tasks = await Promise.all(ids.map((id) => content.loadWriting(id)));
        if (!tasks.every((t) => t !== undefined)) {
          setProblem({ kind: 'error' });
          return;
        }
      } else {
        const tasks = await Promise.all(ids.map((id) => content.loadObjective(id)));
        if (!tasks.every((t): t is TaskContent => t !== undefined)) {
          setProblem({ kind: 'error' });
          return;
        }
        if (activity === 'listening') {
          const missing = await unavailableRecordings(tasks);
          if (missing.length > 0) {
            setProblem({ kind: 'audio', titles: missing.map((t) => t.title) });
            return;
          }
        }
      }
      const attempt = prepare(newSectionAttempt(sectionLevel, activity, ids, Date.now()));
      await attempts.save(attempt);
      void requestPersistentStorage();
      onStarted(attempt);
    } catch (error) {
      console.error('Could not start the section', error);
      setProblem({ kind: 'error' });
    } finally {
      setStarting(false);
    }
  }

  return { start, starting, problem };
}
