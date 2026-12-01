import type { TaskContent } from '../../content/taskContent';
import { GappedTextTask } from './GappedTextTask';
import { MatchingTask } from './MatchingTask';
import { MultipleChoiceTask } from './MultipleChoiceTask';
import { SentenceCompletionTask } from './SentenceCompletionTask';
import { StimulusText } from './StimulusText';
import type { TaskComponentProps } from './taskProps';

export function TaskView({ task, ...rest }: TaskComponentProps<TaskContent>) {
  switch (task.type) {
    case 'matching':
      return (
        <div className="space-y-4">
          <StimulusText stimulus={task.stimulus} />
          <MatchingTask task={task} {...rest} />
        </div>
      );
    case 'gapped-text':
      return <GappedTextTask task={task} {...rest} />;
    case 'multiple-choice':
      return <MultipleChoiceTask task={task} {...rest} />;
    case 'sentence-completion':
      return <SentenceCompletionTask task={task} {...rest} />;
  }
}
