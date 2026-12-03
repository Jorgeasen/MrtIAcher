import { useTranslation } from 'react-i18next';

/** Content that could not be loaded (offline, missing file): a translated message and a retry. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="space-y-3">
      <p>{t('common.loadError')}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded bg-indigo-600 px-3 py-2 text-sm text-white"
      >
        {t('common.retry')}
      </button>
    </div>
  );
}
