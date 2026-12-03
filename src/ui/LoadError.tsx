import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { markRetry, retryRecently } from './loadErrorState';

/**
 * Content that could not be loaded (offline, missing file): a translated message and a retry.
 * The loading hooks unmount this while retrying, so the last press is remembered at module level:
 * if it shows again soon after (some browsers, Safari in particular, cache a failed dynamic
 * `import()`), the button offers a page reload instead.
 */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const [reload] = useState(retryRecently);
  const onClick = () => {
    if (reload) {
      window.location.reload();
      return;
    }
    markRetry();
    onRetry();
  };
  return (
    <div role="alert" className="space-y-3">
      <p>{t('common.loadError')}</p>
      <button
        type="button"
        onClick={onClick}
        className="rounded bg-indigo-600 px-3 py-2 text-sm text-white"
      >
        {reload ? t('common.reload') : t('common.retry')}
      </button>
    </div>
  );
}
