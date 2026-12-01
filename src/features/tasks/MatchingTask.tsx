import { useTranslation } from 'react-i18next';
import type { MatchingContent } from '../../content/taskContent';
import { OptionList } from './OptionList';
import { OptionSelect } from './OptionSelect';
import { overuseWarnings } from './overuse';
import { OveruseNotice } from './OveruseNotice';
import type { TaskComponentProps } from './taskProps';

export function MatchingTask({
  task,
  taskSpec,
  answers,
  onChange,
  disabled,
}: TaskComponentProps<MatchingContent>) {
  const { t } = useTranslation();
  const warnings = overuseWarnings(task, taskSpec, answers);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <OptionList title={t('task.options')} options={task.options} />
      <ol className="min-w-0 space-y-3">
        {task.items.map((item) => (
          <li key={item.id} className="space-y-1 rounded border border-slate-200 bg-white p-3">
            <p className="text-sm break-words">{item.prompt}</p>
            <OptionSelect
              label={t('task.item', { id: item.id })}
              value={answers[item.id]}
              options={task.options}
              onChange={(v) => onChange(item.id, v)}
              disabled={disabled}
            />
            <OveruseNotice warning={warnings.get(item.id)} />
          </li>
        ))}
      </ol>
    </div>
  );
}
