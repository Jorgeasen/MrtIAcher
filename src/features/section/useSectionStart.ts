import { useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { getExamSpec } from '../../content/examSpecs';
import type { TaskContent } from '../../content/taskContent';
import type { Attempt } from '../../data/attempts';
import { requestPersistentStorage } from '../../data/requestPersistentStorage';
import { useRepositories } from '../../data/RepositoryProvider';
import { composeSection } from '../../domain/taskSelection';
import type { ObjectiveActivity } from '../../domain/types';
import { newSectionAttempt, unavailableRecordings } from './sectionHelpers';

const RECENT_TASKS = 10;

export type StartProblem =
  { kind: 'noContent' } | { kind: 'audio'; titles: string[] } | { kind: 'error' };

/** Composes the section, checks the recordings (listening) and creates the attempt. */
export function useSectionStart(activity: ObjectiveActivity, onStarted: (a: Attempt) => void) {
  const content = useContent();
  const { attempts } = useRepositories();
  const { settings } = useSettings();
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<StartProblem | undefined>();

  async function start() {
    if (starting) return;
    setStarting(true);
    setProblem(undefined);
    try {
      const level = settings.targetLevel;
      const slots = getExamSpec(level).activities[activity].tasks.map((s) => s.id);
      const recent = await attempts.recentTaskIds(activity, RECENT_TASKS);
      const picked = composeSection(slots, content.listRefs(level, activity), recent, Math.random);
      if (!picked) {
        setProblem({ kind: 'noContent' });
        return;
      }
      const tasks = picked.map((ref) => content.get(ref.id));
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
      const attempt = newSectionAttempt(
        level,
        activity,
        tasks.map((t) => t.id),
        Date.now(),
      );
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
