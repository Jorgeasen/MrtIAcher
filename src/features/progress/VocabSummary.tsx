import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card } from '../../ui/Card';
import { LINK_CLASS } from '../../ui/linkClass';
import { LoadError } from '../../ui/LoadError';
import type { ProgressView } from './useProgress';

type Ready = Extract<ProgressView, { phase: 'ready' }>;

/** Words for today, learned and still learning. */
export function VocabSummary({ view }: { view: Ready }) {
  const { t } = useTranslation();
  const { vocab } = view;
  return (
    <Card as="section" className="space-y-2">
      <h2 className="text-lg leading-snug font-extrabold">{t('progress.vocab.title')}</h2>
      {vocab.status === 'loading' ? (
        <p>{t('common.loading')}</p>
      ) : vocab.status === 'error' ? (
        <LoadError onRetry={vocab.retry} />
      ) : !vocab.started ? (
        <p className="text-ink/75">{t('progress.vocab.empty')}</p>
      ) : (
        <ul className="space-y-1">
          {vocab.dueCount !== undefined && (
            <li>{t('vocabulary.dueCount', { count: vocab.dueCount })}</li>
          )}
          <li>{t('progress.vocab.learned', { count: vocab.learned })}</li>
          <li>{t('progress.vocab.learning', { count: vocab.learning })}</li>
        </ul>
      )}
      <Link to="/vocabulary" className={LINK_CLASS}>
        {t('progress.vocab.open')}
      </Link>
    </Card>
  );
}
