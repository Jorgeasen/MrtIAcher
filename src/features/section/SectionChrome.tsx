import { useTranslation } from 'react-i18next';
import { formatClock, type SectionClock } from './useSectionClock';

export function ClockBadge({ clock }: { clock: SectionClock }) {
  const { t } = useTranslation();
  return (
    <p className="text-lg font-semibold tabular-nums" role="timer">
      {t('section.timeLeft', { time: formatClock(clock.remainingMs) })}
    </p>
  );
}

/** Failed answer save: only a warning, because the next change saves the whole latest state. */
export function AnswerSaveWarning({ visible }: { visible: boolean }) {
  const { t } = useTranslation();
  if (!visible) return null;
  return (
    <p role="alert" className="text-sm text-red-700">
      {t('practice.saveError')}
    </p>
  );
}

export function SubmitProblem({
  visible,
  onRetry,
  disabled,
}: {
  visible: boolean;
  onRetry: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  if (!visible) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-700">
      <p>{t('section.submitError')}</p>
      <button
        type="button"
        disabled={disabled}
        onClick={onRetry}
        className="rounded border border-slate-300 bg-white px-3 py-1 text-slate-900 disabled:opacity-60"
      >
        {t('section.retrySubmit')}
      </button>
    </div>
  );
}
