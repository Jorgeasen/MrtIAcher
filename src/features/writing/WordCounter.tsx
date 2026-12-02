import { useTranslation } from 'react-i18next';
import { countWords } from '../../domain/wordCount';
import { wordRangeState } from './writingHelpers';

const STATE_CLASS = {
  below: 'text-amber-800',
  within: 'text-emerald-800',
  above: 'text-amber-800',
} as const;

/** Live word count against the slot's range: guidance only, it never blocks. */
export function WordCounter({ text, min, max }: { text: string; min: number; max: number }) {
  const { t } = useTranslation();
  const count = countWords(text);
  const state = wordRangeState(count, min, max);
  return (
    <p
      data-state={state}
      className={`flex flex-wrap gap-x-2 text-sm tabular-nums ${STATE_CLASS[state]}`}
    >
      <span>{t('writing.counter', { count, min, max })}</span>
      <span>{t(`writing.range.${state}`)}</span>
    </p>
  );
}
