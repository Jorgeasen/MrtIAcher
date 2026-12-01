import type { ScorableTask } from '../domain/taskScoring';
import type { TaskSpec } from './examSpec';
import type { TaskContent } from './taskContent';

export function toScorableTask(task: TaskContent, taskSpec: TaskSpec): ScorableTask {
  const common = {
    type: task.type,
    penaltyPerExtraAnswer: taskSpec.penaltyPerExtraAnswer ?? 0,
    ...(taskSpec.maxWordsPerAnswer !== undefined
      ? { maxWordsPerAnswer: taskSpec.maxWordsPerAnswer }
      : {}),
  };
  switch (task.type) {
    case 'matching':
      return {
        ...common,
        reusableOptions: task.reusableOptions,
        items: task.items.map((i) => ({ id: i.id, accepted: [i.answer] })),
      };
    case 'gapped-text':
    case 'multiple-choice':
      return {
        ...common,
        reusableOptions: false,
        items: task.items.map((i) => ({ id: i.id, accepted: [i.answer] })),
      };
    case 'sentence-completion':
      return {
        ...common,
        reusableOptions: false,
        items: task.items.map((i) => ({ id: i.id, accepted: [...i.answers] })),
      };
  }
}
