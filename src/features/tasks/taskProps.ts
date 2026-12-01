import type { TaskSpec } from '../../content/examSpec';
import type { Answers } from '../../domain/taskScoring';

export interface TaskComponentProps<T> {
  task: T;
  taskSpec: TaskSpec;
  answers: Answers;
  onChange: (itemId: string, value: string) => void;
  disabled?: boolean;
}
