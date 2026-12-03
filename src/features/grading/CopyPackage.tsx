import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { FIELD_BASE_CLASS } from '../../ui/fieldClass';

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * "Copy package" (or another label). When the clipboard is missing or refuses, the package is shown in a read-only box
 * with "Select all", so it can still be copied by hand.
 */
export function CopyPackage({
  text,
  label,
  boxLabel,
  variant = 'primary',
}: {
  text: string;
  /** Secondary when another action on the screen is the main one. */
  variant?: 'primary' | 'secondary';
  /** Button text; "Copy package" by default. */
  label?: string;
  /** Label of the fallback box; "Correction package" by default. */
  boxLabel?: string;
}) {
  const { t } = useTranslation();
  const [state, setState] = useState<CopyState>('idle');
  const box = useRef<HTMLTextAreaElement>(null);

  async function copy() {
    try {
      // `navigator.clipboard` is missing outside secure contexts and in some browsers.
      const clipboard = navigator.clipboard as Clipboard | undefined;
      if (!clipboard) throw new Error('No clipboard');
      await clipboard.writeText(text);
      setState('copied');
    } catch (error) {
      console.error('Could not copy the package', error);
      setState('failed');
    }
  }

  return (
    <div className="space-y-2">
      <Button variant={variant} onClick={() => void copy()}>
        {label ?? t('writing.grading.copy')}
      </Button>
      {state === 'copied' && (
        <p role="status" className="text-sm font-semibold text-success">
          {t('writing.grading.copied')}
        </p>
      )}
      {state === 'failed' && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-warning">{t('writing.grading.copyFailed')}</p>
          <label className="block space-y-1">
            <span className="text-sm font-semibold">
              {boxLabel ?? t('writing.grading.packageLabel')}
            </span>
            <textarea
              ref={box}
              readOnly
              value={text}
              rows={8}
              className={`${FIELD_BASE_CLASS} block w-full p-2 font-mono text-xs`}
            />
          </label>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              box.current?.focus();
              box.current?.select();
              // iOS Safari ignores select() on a textarea; the explicit range works there.
              box.current?.setSelectionRange(0, text.length);
            }}
          >
            {t('writing.grading.selectAll')}
          </Button>
        </div>
      )}
    </div>
  );
}
