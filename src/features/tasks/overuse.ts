import type { TaskSpec } from '../../content/examSpec';
import type { GappedTextContent, MatchingContent } from '../../content/taskContent';
import { toScorableTask } from '../../content/toScorableTask';
import { overusedOptions, type Answers } from '../../domain/taskScoring';

export interface OveruseWarning {
  option: string;
  points: number;
}

/** itemId → aviso, para los ítems cuya opción se usa en más ítems de los permitidos. */
export function overuseWarnings(
  task: MatchingContent | GappedTextContent,
  taskSpec: TaskSpec,
  answers: Answers,
): Map<string, OveruseWarning> {
  const scorable = toScorableTask(task, taskSpec);
  const overused = overusedOptions(scorable, answers);
  const warnings = new Map<string, OveruseWarning>();
  for (const option of overused) {
    const users = task.items.filter((i) => answers[i.id]?.trim() === option);
    const points = (users.length - 1) * scorable.penaltyPerExtraAnswer;
    for (const item of users) warnings.set(item.id, { option, points });
  }
  return warnings;
}
