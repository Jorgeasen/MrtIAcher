import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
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

  if (view.phase === 'loading') {
    return (
      <SkillFrame title={t('nav.mockExam')} skill="mock">
        <p>{t('practice.loading')}</p>
      </SkillFrame>
    );
  }
  if (view.phase === 'closed') return <Navigate to={mockId ? mockPath(mockId) : '/mock'} replace />;
  if (view.phase === 'error' || !mode) {
    return (
      <SkillFrame title={t('nav.mockExam')} skill="mock">
        <p>{t('practice.loadError')}</p>
        <Link to="/mock" className={LINK_CLASS}>
          {t('practice.back')}
        </Link>
      </SkillFrame>
    );
  }

  const { mock } = view;
  const activity = mock.steps[view.index]?.activity;
  const key = `${mock.id}-${view.index}`;
  const crumb = t('mock.stepBanner', { n: view.index + 1, total: mock.steps.length });
  const stepMode = { ...mode, crumb };
  // Every step shows where it sits in its header's crumb.
  if (activity === 'writing') return <WritingSectionPage key={key} mock={stepMode} />;
  if (activity === 'speaking') return <SpeakingSectionPage key={key} mock={stepMode} />;
  return <SectionPage key={key} activity={activity} mock={stepMode} />;
}
