import { useTranslation } from 'react-i18next';

export function StorageWarning() {
  const { t } = useTranslation();
  return (
    <p
      role="status"
      className="border-b border-warning/30 bg-warning-soft pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] py-2 text-sm font-semibold text-ink"
    >
      {t('storage.warning')}
    </p>
  );
}
