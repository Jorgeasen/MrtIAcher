import { useTranslation } from 'react-i18next';

export function StorageWarning() {
  const { t } = useTranslation();
  return (
    <p
      role="status"
      className="border-b border-amber-300 bg-amber-100 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] py-2 text-sm text-amber-900"
    >
      {t('storage.warning')}
    </p>
  );
}
