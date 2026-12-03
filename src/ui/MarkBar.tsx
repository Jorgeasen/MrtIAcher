import { useTranslation } from 'react-i18next';
import { formatMark } from './formatMark';

interface MarkBarProps {
  /** Mark from 0 to 10; 'pending' while it waits to be marked; null when there is none yet. */
  mark: number | 'pending' | null;
  /** Pass mark, shown as a tick on the bar. */
  min: number;
  /** Hide the visible «pending» word, when the text next to the bar already says so. */
  hidePendingText?: boolean;
}

// Rounded to a tenth of a percent so float noise (6.2 * 10 = 62.000…01) never reaches the style.
const percent = (value: number) => `${Math.round(Math.min(10, Math.max(0, value)) * 100) / 10}%`;

/** A 0-10 bar with a tick at the pass mark. The colour is never the only signal: it is labelled. */
export function MarkBar({ mark, min, hidePendingText = false }: MarkBarProps) {
  const { t, i18n } = useTranslation();
  const minText = formatMark(i18n.language, min);
  const label =
    mark === 'pending'
      ? t('ui.markBar.pendingLabel', { min: minText })
      : mark === null
        ? t('ui.markBar.none', { min: minText })
        : t('ui.markBar.value', { mark: formatMark(i18n.language, mark), min: minText });

  return (
    <div className="flex items-center gap-2">
      <div
        role="img"
        aria-label={label}
        className="relative h-1.5 min-w-0 flex-1 rounded-full bg-ink/15"
      >
        {typeof mark === 'number' && (
          <div
            data-part="fill"
            className="h-full rounded-full bg-ink"
            style={{ width: percent(mark) }}
          />
        )}
        <div
          data-part="min"
          className="absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 bg-ink ring-1 ring-surface"
          style={{ left: percent(min) }}
        />
      </div>
      {mark === 'pending' && !hidePendingText && (
        <span aria-hidden="true" className="text-xs font-semibold text-ink">
          {t('ui.markBar.pending')}
        </span>
      )}
    </div>
  );
}
