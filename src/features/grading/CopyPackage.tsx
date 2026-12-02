import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * "Copy package" (or another label). When the clipboard is missing or refuses, the package is shown in a read-only box
 * with "Select all", so it can still be copied by hand.
 */
export function CopyPackage({
  text,
  label,
  boxLabel,
}: {
  text: string;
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
      <button
        type="button"
        className="rounded bg-indigo-600 px-4 py-2 text-white"
        onClick={() => void copy()}
      >
        {label ?? t('writing.grading.copy')}
      </button>
      {state === 'copied' && (
        <p role="status" className="text-sm text-green-800">
          {t('writing.grading.copied')}
        </p>
      )}
      {state === 'failed' && (
        <div className="space-y-2">
          <p className="text-sm text-amber-800">{t('writing.grading.copyFailed')}</p>
          <label className="block space-y-1">
            <span className="text-sm font-medium">
              {boxLabel ?? t('writing.grading.packageLabel')}
            </span>
            <textarea
              ref={box}
              readOnly
              value={text}
              rows={8}
              className="block w-full rounded border border-slate-300 p-2 font-mono text-xs"
            />
          </label>
          <button
            type="button"
            className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
            onClick={() => {
              box.current?.focus();
              box.current?.select();
              // iOS Safari ignores select() on a textarea; the explicit range works there.
              box.current?.setSelectionRange(0, text.length);
            }}
          >
            {t('writing.grading.selectAll')}
          </button>
        </div>
      )}
    </div>
  );
}
