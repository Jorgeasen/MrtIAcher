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
          // A Card's look on a fieldset; the floated legend sits inside the border, not on it.
          <fieldset
            key={item.id}
            role="radiogroup"
            className="min-w-0 rounded-xl border border-line bg-surface p-4"
          >
            <legend className="float-left mb-2 w-full font-semibold break-words">
              {t('task.item', { id: item.id })}. {item.prompt}
            </legend>
            <div className="clear-left space-y-1">
              {item.options.map((o) => (
                <label
                  key={o.id}
                  className="flex min-h-11 items-start gap-3 rounded-lg px-2 py-2 hover:bg-canvas has-checked:bg-canvas"
                >
                  <input
                    type="radio"
                    name={`item-${item.id}`}
                    value={o.id}
                    checked={answers[item.id] === o.id}
                    disabled={disabled}
                    onChange={() => onChange(item.id, o.id)}
                    className="mt-1 h-4 w-4 shrink-0 accent-cobalt"
                  />
                  <span className="break-words">
                    <span className="font-extrabold">{o.id}</span> {o.text}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </div>
  );
}
