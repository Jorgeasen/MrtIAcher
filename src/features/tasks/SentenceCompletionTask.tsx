import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { BLANK, type SentenceCompletionContent } from '../../content/taskContent';
import { Card } from '../../ui/Card';
import { FIELD_CLASS } from '../../ui/fieldClass';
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
          <Card as="li" key={item.id} className="leading-9 break-words">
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
              className={`${FIELD_CLASS} mx-1 w-32 max-w-full`}
            />
            {rest.map((part, i) => (
              <Fragment key={i}>{part}</Fragment>
            ))}
          </Card>
        );
      })}
    </ol>
  );
}
