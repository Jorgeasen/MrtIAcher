import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';

/** Failed autosave: the text is still in memory and is saved again with the next change. */
export function TextSaveWarning({ visible }: { visible: boolean }) {
  const { t } = useTranslation();
  if (!visible) return null;
  return (
    <p role="alert" className="text-sm font-semibold text-danger">
      {t('writing.saveError')}
    </p>
  );
}

/** A destructive "discard" action that needs a second tap; `children` is the first-tap label. */
export function DiscardButton({
  onConfirm,
  className,
  children,
  confirmKey = 'writing.discardConfirm',
  yesKey = 'writing.discardYes',
  noKey = 'writing.discardNo',
}: {
  onConfirm: () => void;
  className?: string;
  children: ReactNode;
  /** i18n keys of the confirmation text and its two buttons (default: discarding a text). */
  confirmKey?: string;
  yesKey?: string;
  noKey?: string;
}) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        className={className ?? buttonClass('secondary', 'sm')}
        onClick={() => setConfirming(true)}
      >
        {children}
      </button>
    );
  }
  return (
    <div role="group" className="space-y-2 rounded-xl border border-danger/30 bg-danger-soft p-3">
      <p>{t(confirmKey)}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          size="sm"
          onClick={() => {
            setConfirming(false);
            onConfirm();
          }}
        >
          {t(yesKey)}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
          {t(noKey)}
        </Button>
      </div>
    </div>
  );
}

/** "Hand in" with a confirmation step. */
export function HandInButton({
  submitting,
  onConfirm,
}: {
  submitting: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Button
        disabled={submitting}
        className="w-full sm:w-auto"
        onClick={() => setConfirming(true)}
      >
        {submitting ? t('writing.submitting') : t('writing.submit')}
      </Button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl border border-warning/30 bg-warning-soft p-3">
      <p>{t('writing.confirm')}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={submitting}
          onClick={() => {
            setConfirming(false);
            onConfirm();
          }}
        >
          {t('writing.confirmYes')}
        </Button>
        <Button variant="secondary" onClick={() => setConfirming(false)}>
          {t('writing.confirmNo')}
        </Button>
      </div>
    </div>
  );
}
