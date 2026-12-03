import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaskSpec } from '../../content/examSpec';
import type { WritingTaskContent } from '../../content/writingContent';
import { Card } from '../../ui/Card';
import { FIELD_BASE_CLASS } from '../../ui/fieldClass';
import { InfographicCard } from './InfographicCard';
import { WordCounter } from './WordCounter';
import type { WritingMedium } from './writingHelpers';

/**
 * One writing task: instructions, points, (coproduction) message and infographic, answer area.
 * The task's title is in the page header.
 */
export function WritingTaskView({
  task,
  spec,
  text,
  medium,
  onChange,
  disabled = false,
}: {
  task: WritingTaskContent;
  spec: TaskSpec;
  text: string;
  medium: WritingMedium;
  onChange: (text: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const answerId = useId();
  const counterId = useId();
  const min = spec.wordsMin ?? 0;
  const max = spec.wordsMax ?? 0;
  const summary = 'cursor-pointer font-extrabold';

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <p>{task.instructions}</p>
        <ul className="list-disc space-y-1 pl-5">
          {task.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </Card>

      {task.type === 'written-coproduction-mediation' && (
        <>
          <p className="text-sm text-ink/75">{task.mediationFocus}</p>
          <Card>
            <details open>
              <summary className={summary}>{t('writing.message')}</summary>
              <div className="mt-2 space-y-1 break-words">
                <p className="text-sm text-ink/75">
                  {t('writing.messageFrom', { from: task.input.from })}
                </p>
                {task.input.subject && (
                  <p className="text-sm text-ink/75">
                    {t('writing.messageSubject', { subject: task.input.subject })}
                  </p>
                )}
                <p className="whitespace-pre-line">{task.input.body}</p>
              </div>
            </details>
          </Card>
          <details open>
            <summary className={summary}>{t('writing.infographic')}</summary>
            <div className="mt-2">
              <InfographicCard infographic={task.infographic} />
            </div>
          </details>
        </>
      )}

      {medium === 'paper' ? (
        <div className="space-y-1 rounded-xl border border-warning/30 bg-warning-soft p-4">
          <p>{t('writing.paperNotice')}</p>
          <p className="text-sm">{t('writing.paperTarget', { min, max })}</p>
        </div>
      ) : (
        <div className="space-y-1">
          <label htmlFor={answerId} className="font-semibold">
            {t('writing.answer')}
          </label>
          <textarea
            id={answerId}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            aria-describedby={counterId}
            disabled={disabled}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            rows={12}
            className={`${FIELD_BASE_CLASS} block min-h-[50vh] w-full p-3 text-base`}
          />
          <WordCounter id={counterId} text={text} min={min} max={max} />
        </div>
      )}
    </div>
  );
}
