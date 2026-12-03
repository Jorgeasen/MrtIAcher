import { useTranslation } from 'react-i18next';
import type { OveruseWarning } from './overuse';

export function OveruseNotice({ warning }: { warning: OveruseWarning | undefined }) {
  const { t } = useTranslation();
  if (!warning) return null;
  return (
    <p role="status" className="text-sm font-semibold text-warning">
      {t('task.overused', { option: warning.option, count: warning.points })}
    </p>
  );
}
