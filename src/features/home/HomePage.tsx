import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from '../../ui/PageHeader';
import { useDueCount } from '../vocabulary/useVocabOverview';

// Temporary until the Home redesign: the hero header keeps Settings reachable on phones.
export function HomePage() {
  const { t } = useTranslation();
  const dueCount = useDueCount();
  return (
    <div>
      <PageHeader variant="hero" title="MrtIAcher" />
      {dueCount !== undefined && (
        <Link
          to="/vocabulary"
          className="block rounded-2xl border border-line bg-surface p-4 font-semibold text-cobalt underline"
        >
          {t('vocabulary.dueCount', { count: dueCount })}
        </Link>
      )}
    </div>
  );
}
