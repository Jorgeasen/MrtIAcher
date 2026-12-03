import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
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
      <p className="font-semibold text-danger">{t('common.loadError')}</p>
      <Button variant="secondary" size="sm" onClick={onClick}>
        {reload ? t('common.reload') : t('common.retry')}
      </Button>
    </div>
  );
}
