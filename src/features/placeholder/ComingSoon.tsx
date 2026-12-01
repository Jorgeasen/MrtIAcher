import { useTranslation } from 'react-i18next';

export function ComingSoon() {
  const { t } = useTranslation();
  return <p className="text-slate-600">{t('placeholder.comingSoon')}</p>;
}
