import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { formatClock, type SectionClock } from './useSectionClock';

export function ClockBadge({ clock }: { clock: SectionClock }) {
  const { t } = useTranslation();
  return (
    <p className="text-lg font-extrabold tabular-nums" role="timer">
      {t('section.timeLeft', { time: formatClock(clock.remainingMs) })}
    </p>
  );
}

/** Failed answer save: only a warning, because the next change saves the whole latest state. */
export function AnswerSaveWarning({ visible }: { visible: boolean }) {
  const { t } = useTranslation();
  if (!visible) return null;
  return (
    <p role="alert" className="text-sm font-semibold text-danger">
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
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft p-3 text-sm"
    >
      <p className="font-semibold text-danger">{t('section.submitError')}</p>
      <Button variant="secondary" size="sm" disabled={disabled} onClick={onRetry}>
        {t('section.retrySubmit')}
      </Button>
    </div>
  );
}
