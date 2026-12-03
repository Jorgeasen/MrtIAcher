import { useTranslation } from 'react-i18next';
import { countWords } from '../../domain/wordCount';
import { wordRangeState } from './writingHelpers';

const STATE_CLASS = {
  below: 'text-warning',
  within: 'text-success',
  above: 'text-warning',
} as const;

/** Live word count against the slot's range: guidance only, it never blocks. */
export function WordCounter({
  id,
  text,
  min,
  max,
}: {
  id?: string;
  text: string;
  min: number;
  max: number;
}) {
  const { t } = useTranslation();
  const count = countWords(text);
  const state = wordRangeState(count, min, max);
  return (
    <p
      id={id}
      data-state={state}
      className={`flex flex-wrap gap-x-2 text-sm font-semibold tabular-nums ${STATE_CLASS[state]}`}
    >
      <span>{t('writing.counter', { count, min, max })}</span>
      {/* Only the state is announced, when it changes; the count would speak on every keystroke. */}
      <span aria-live="polite">{t(`writing.range.${state}`)}</span>
    </p>
  );
}
