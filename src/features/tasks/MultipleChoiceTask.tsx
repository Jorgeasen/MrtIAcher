import { useTranslation } from 'react-i18next';
import type { MultipleChoiceContent } from '../../content/taskContent';
import { StimulusText } from './StimulusText';
import type { TaskComponentProps } from './taskProps';

export function MultipleChoiceTask({
  task,
  answers,
  onChange,
  disabled,
}: TaskComponentProps<MultipleChoiceContent>) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <StimulusText stimulus={task.stimulus} />
      <div className="min-w-0 space-y-3">
        {task.items.map((item) => (
          <fieldset
            key={item.id}
            role="radiogroup"
            className="space-y-1 rounded border border-slate-200 bg-white p-3"
          >
            <legend className="px-1 text-sm font-medium break-words">
              {t('task.item', { id: item.id })}. {item.prompt}
            </legend>
            {item.options.map((o) => (
              <label key={o.id} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name={`item-${item.id}`}
                  value={o.id}
                  checked={answers[item.id] === o.id}
                  disabled={disabled}
                  onChange={() => onChange(item.id, o.id)}
                  className="mt-1"
                />
                <span className="break-words">
                  <span className="font-semibold">{o.id}</span> {o.text}
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </div>
  );
}
