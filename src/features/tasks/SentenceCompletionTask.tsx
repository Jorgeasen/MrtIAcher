import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { BLANK, type SentenceCompletionContent } from '../../content/taskContent';
import type { TaskComponentProps } from './taskProps';

export function SentenceCompletionTask({
  task,
  answers,
  onChange,
  disabled,
}: TaskComponentProps<SentenceCompletionContent>) {
  const { t } = useTranslation();
  return (
    <ol className="min-w-0 space-y-3">
      {task.items.map((item) => {
        const [before = '', ...rest] = item.prompt.split(BLANK);
        return (
          <li key={item.id} className="rounded border border-slate-200 bg-white p-3 break-words">
            {before}
            <input
              type="text"
              aria-label={t('task.answer', { id: item.id })}
              value={answers[item.id] ?? ''}
              disabled={disabled}
              onChange={(e) => onChange(item.id, e.target.value)}
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              className="mx-1 w-32 max-w-full rounded border border-slate-300 px-2 py-1"
            />
            {rest.map((part, i) => (
              <Fragment key={i}>{part}</Fragment>
            ))}
          </li>
        );
      })}
    </ol>
  );
}
