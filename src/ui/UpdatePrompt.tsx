import { useRegisterSW } from 'virtual:pwa-register/react';
import { useTranslation } from 'react-i18next';

export function UpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 border-b border-indigo-300 bg-indigo-50 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] py-2 text-sm text-indigo-900"
    >
      <span>{t('update.newVersion')}</span>
      <button
        type="button"
        className="rounded bg-indigo-600 px-3 py-1 font-medium text-white"
        onClick={() => void updateServiceWorker(true)}
      >
        {t('update.action')}
      </button>
    </div>
  );
}
