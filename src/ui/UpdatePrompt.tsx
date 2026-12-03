import { useRegisterSW } from 'virtual:pwa-register/react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';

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
      className="flex items-center justify-between gap-3 border-b border-cobalt/30 bg-cobalt/10 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] py-2 text-sm font-semibold text-ink"
    >
      <span>{t('update.newVersion')}</span>
      <Button variant="secondary" size="sm" onClick={() => void updateServiceWorker(true)}>
        {t('update.action')}
      </Button>
    </div>
  );
}
