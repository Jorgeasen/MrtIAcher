import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaskSpec } from '../../content/examSpec';
import type { WritingTaskContent } from '../../content/writingContent';
import { InfographicCard } from './InfographicCard';
import { WordCounter } from './WordCounter';
import type { WritingMedium } from './writingHelpers';

/** One writing task: instructions, points, (coproduction) message and infographic, answer area. */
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
  const block = 'rounded border border-slate-200 bg-white p-3';
  const summary = 'cursor-pointer font-semibold';

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{task.title}</h2>
      <p>{task.instructions}</p>
      <ul className="list-disc space-y-1 pl-5">
        {task.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>

      {task.type === 'written-coproduction-mediation' && (
        <>
          <p className="text-sm text-slate-700">{task.mediationFocus}</p>
          <details open className={block}>
            <summary className={summary}>{t('writing.message')}</summary>
            <div className="mt-2 space-y-1 break-words">
              <p className="text-sm text-slate-600">
                {t('writing.messageFrom', { from: task.input.from })}
              </p>
              {task.input.subject && (
                <p className="text-sm text-slate-600">
                  {t('writing.messageSubject', { subject: task.input.subject })}
                </p>
              )}
              <p className="whitespace-pre-line">{task.input.body}</p>
            </div>
          </details>
          <details open className={block}>
            <summary className={summary}>{t('writing.infographic')}</summary>
            <div className="mt-2">
              <InfographicCard infographic={task.infographic} />
            </div>
          </details>
        </>
      )}

      {medium === 'paper' ? (
        <div className="space-y-1 rounded border border-amber-300 bg-amber-50 p-3">
          <p>{t('writing.paperNotice')}</p>
          <p className="text-sm">{t('writing.paperTarget', { min, max })}</p>
        </div>
      ) : (
        <div className="space-y-1">
          <label htmlFor={answerId} className="font-medium">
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
            className="block min-h-[50vh] w-full rounded border border-slate-300 p-2 text-base disabled:bg-slate-100"
          />
          <WordCounter id={counterId} text={text} min={min} max={max} />
        </div>
      )}
    </div>
  );
}
