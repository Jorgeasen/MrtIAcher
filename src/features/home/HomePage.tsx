import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useDueCount } from '../vocabulary/useVocabOverview';

export function HomePage() {
  const { t } = useTranslation();
  const dueCount = useDueCount();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">MrtIAcher</h1>
      {dueCount !== undefined && (
        <Link
          to="/vocabulary"
          className="block rounded border border-slate-200 bg-white p-4 font-medium text-indigo-700 underline"
        >
          {t('vocabulary.dueCount', { count: dueCount })}
        </Link>
      )}
    </div>
  );
}
