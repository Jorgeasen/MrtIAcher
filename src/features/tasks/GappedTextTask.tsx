import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import type { GappedTextContent } from '../../content/taskContent';
import { Card } from '../../ui/Card';
import { OptionList } from './OptionList';
import { OptionSelect } from './OptionSelect';
import { overuseWarnings } from './overuse';
import { OveruseNotice } from './OveruseNotice';
import type { TaskComponentProps } from './taskProps';

const GAP_SPLIT = /\{\{gap:([^}]*)\}\}/;

export function GappedTextTask({
  task,
  taskSpec,
  answers,
  onChange,
  disabled,
}: TaskComponentProps<GappedTextContent>) {
  const { t } = useTranslation();
  const warnings = overuseWarnings(task, taskSpec, answers);
  const paragraphs = task.stimulus?.kind === 'text' ? task.stimulus.paragraphs : [];
  const title = task.stimulus?.kind === 'text' ? task.stimulus.title : undefined;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="min-w-0 space-y-3 md:order-last">
        <OptionList title={t('task.candidates')} options={task.candidates} />
        {[...warnings].map(([itemId, warning]) => (
          <div key={itemId} className="space-y-0.5">
            <p className="text-xs text-ink/75">{t('task.gap', { id: itemId })}</p>
            <OveruseNotice warning={warning} />
          </div>
        ))}
      </div>
      <Card as="article" elevated className="min-w-0 space-y-3 leading-8">
        {title && <h2 className="text-lg leading-snug font-extrabold">{title}</h2>}
        {paragraphs.map((p, i) => (
          <p key={p.id ?? i} className="break-words">
            {p.text
              .split(GAP_SPLIT)
              .map((part, j) =>
                j % 2 === 0 ? (
                  <Fragment key={j}>{part}</Fragment>
                ) : (
                  <OptionSelect
                    key={j}
                    inline
                    describe
                    label={t('task.gap', { id: part })}
                    value={answers[part]}
                    options={task.candidates}
                    onChange={(v) => onChange(part, v)}
                    disabled={disabled}
                  />
                ),
              )}
          </p>
        ))}
      </Card>
    </div>
  );
}
