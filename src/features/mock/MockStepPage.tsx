import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router';
import { SectionPage } from '../section/SectionPage';
import { SpeakingSectionPage } from '../speaking/SpeakingSectionPage';
import { WritingSectionPage } from '../writing/WritingSectionPage';
import { mockPath } from './mockHelpers';
import { useMockStep } from './useMockExam';

/** `/mock/:mockId/step/:index`: the step's section page in mock mode. */
export function MockStepPage() {
  const { t } = useTranslation();
  const { mockId, index } = useParams();
  const { view, mode } = useMockStep(mockId, index);

  if (view.phase === 'loading') return <p>{t('practice.loading')}</p>;
  if (view.phase === 'closed') return <Navigate to={mockId ? mockPath(mockId) : '/mock'} replace />;
  if (view.phase === 'error' || !mode) {
    return (
      <div className="space-y-3">
        <p>{t('practice.loadError')}</p>
        <Link to="/mock" className="text-indigo-700 underline">
          {t('practice.back')}
        </Link>
      </div>
    );
  }

  const { mock } = view;
  const activity = mock.steps[view.index]?.activity;
  const key = `${mock.id}-${view.index}`;
  const banner = t('mock.stepBanner', { n: view.index + 1, total: mock.steps.length });
  // Reading and listening show the step in their header's crumb; writing and speaking keep the
  // banner above their page until they get the new header (redesign Task 7).
  if (activity !== 'writing' && activity !== 'speaking') {
    return <SectionPage key={key} activity={activity} mock={{ ...mode, crumb: banner }} />;
  }
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-indigo-800">{banner}</p>
      {activity === 'writing' ? (
        <WritingSectionPage key={key} mock={mode} />
      ) : (
        <SpeakingSectionPage key={key} mock={mode} />
      )}
    </div>
  );
}
