import type { ContentCatalog } from '../../content/contentCatalog';
import { gradedCriteria } from '../../content/examSpec';
import { getExamSpec } from '../../content/examSpecs';
import type { MarkContext, TaskMarking } from '../../domain/progress/marks';
import type { Level } from '../../domain/types';

/** Mediation criteria of a written coproduction come from the mediation slot that shares its text. */
function writingMarking(
  level: Level,
  content: Pick<ContentCatalog, 'findRef'>,
  taskId: string,
): TaskMarking | undefined {
  const task = content.findRef(taskId);
  if (task?.activity !== 'writing' || task.level !== level) return undefined;
  const spec = getExamSpec(level);
  const slot = spec.activities.writing.tasks.find((s) => s.id === task.slot);
  if (!slot) return undefined;
  const { own, mediation } = gradedCriteria(spec, slot);
  return {
    part: task.type === 'written-coproduction-mediation' ? 'coproduction' : 'written-production',
    own,
    mediation,
  };
}

function speakingMarking(
  level: Level,
  content: Pick<ContentCatalog, 'findRef'>,
  taskId: string,
): TaskMarking | undefined {
  const task = content.findRef(taskId);
  if ((task?.activity !== 'speaking' && task?.activity !== 'mediation') || task.level !== level) {
    return undefined;
  }
  const spec = getExamSpec(level);
  const slot = spec.activities[task.activity].tasks.find((s) => s.id === task.slot);
  if (!slot) return undefined;
  const { own } = gradedCriteria(spec, slot);
  if (task.type === 'oral-mediation') return { part: 'oral-mediation', own: [], mediation: own };
  return { part: task.type === 'oral-monologue' ? 'monologue' : 'dialogue', own, mediation: [] };
}

/** The marking rules of one level, from the exam spec and the content index (no task bodies). */
export function buildMarkContext(
  level: Level,
  content: Pick<ContentCatalog, 'findRef'>,
): MarkContext {
  return {
    spec: getExamSpec(level),
    criteriaOf: (taskId) =>
      writingMarking(level, content, taskId) ?? speakingMarking(level, content, taskId),
  };
}
