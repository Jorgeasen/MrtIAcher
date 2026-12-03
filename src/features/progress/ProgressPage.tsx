import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../ui/PageHeader';
import { MockList } from '../mock/MockList';
import { EstimateCard } from './EstimateCard';
import { MarkChart } from './MarkChart';
import { StreakCalendar } from './StreakCalendar';
import { useProgress } from './useProgress';
import { VocabSummary } from './VocabSummary';

export function ProgressPage() {
  const { t } = useTranslation();
  const view = useProgress();
  return (
    <div>
      <PageHeader variant="compact" title={t('nav.progress')} />
      <div className="space-y-4">
        {view.phase === 'loading' && <p>{t('practice.loading')}</p>}
        {view.phase === 'error' && (
          <p role="alert" className="font-semibold text-danger">
            {t('practice.loadError')}
          </p>
        )}
        {view.phase === 'ready' && (
          <>
            <EstimateCard view={view} />
            <MarkChart view={view} />
            <StreakCalendar view={view} />
            <VocabSummary view={view} />
            <MockList level={view.level} />
          </>
        )}
      </div>
    </div>
  );
}
