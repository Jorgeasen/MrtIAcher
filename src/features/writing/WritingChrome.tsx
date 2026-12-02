import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Failed autosave: the text is still in memory and is saved again with the next change. */
export function TextSaveWarning({ visible }: { visible: boolean }) {
  const { t } = useTranslation();
  if (!visible) return null;
  return (
    <p role="alert" className="text-sm text-red-700">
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
        className={
          className ?? 'rounded border border-red-300 bg-white px-3 py-2 text-sm text-red-800'
        }
        onClick={() => setConfirming(true)}
      >
        {children}
      </button>
    );
  }
  return (
    <div role="group" className="space-y-2 rounded border border-red-300 bg-red-50 p-3">
      <p>{t(confirmKey)}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded bg-red-700 px-3 py-2 text-sm text-white"
          onClick={() => {
            setConfirming(false);
            onConfirm();
          }}
        >
          {t(yesKey)}
        </button>
        <button
          type="button"
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          onClick={() => setConfirming(false)}
        >
          {t(noKey)}
        </button>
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
  const primary = 'rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60';

  if (!confirming) {
    return (
      <button
        type="button"
        disabled={submitting}
        className={primary}
        onClick={() => setConfirming(true)}
      >
        {submitting ? t('writing.submitting') : t('writing.submit')}
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3">
      <p>{t('writing.confirm')}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={submitting}
          className={primary}
          onClick={() => {
            setConfirming(false);
            onConfirm();
          }}
        >
          {t('writing.confirmYes')}
        </button>
        <button
          type="button"
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          onClick={() => setConfirming(false)}
        >
          {t('writing.confirmNo')}
        </button>
      </div>
    </div>
  );
}
