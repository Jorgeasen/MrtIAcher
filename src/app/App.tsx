import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { ContentProvider } from '../content/ContentProvider';
import { defaultCatalog, type ContentCatalog } from '../content/contentCatalog';
import { defaultVocabulary, type Vocabulary } from '../content/vocabulary';
import { VocabularyProvider } from '../content/VocabularyProvider';
import type { Repositories } from '../data/repositories';
import { RepositoryProvider } from '../data/RepositoryProvider';
import { ActivityHome } from '../features/activity/ActivityHome';
import { HomePage } from '../features/home/HomePage';
import { MediationHub } from '../features/mediation/MediationHub';
import { ComingSoon } from '../features/placeholder/ComingSoon';
import { SettingsPage } from '../features/settings/SettingsPage';
import { SpeakingHome } from '../features/speaking/SpeakingHome';
import { WritingHome } from '../features/writing/WritingHome';
import { StorageWarning } from '../ui/StorageWarning';
import { UpdatePrompt } from '../ui/UpdatePrompt';
import { AppLayout } from './AppLayout';
import { NAV_ITEMS } from './routes';
import { SettingsProvider } from './settings/SettingsProvider';

// Heavy routes load on demand to keep the first load small.
const PracticePage = lazy(() =>
  import('../features/practice/PracticePage').then((m) => ({ default: m.PracticePage })),
);
const PracticeReviewPage = lazy(() =>
  import('../features/practice/PracticePage').then((m) => ({ default: m.PracticeReviewPage })),
);
const SectionPage = lazy(() =>
  import('../features/section/SectionPage').then((m) => ({ default: m.SectionPage })),
);
const WritingPracticePage = lazy(() =>
  import('../features/writing/WritingPracticePage').then((m) => ({
    default: m.WritingPracticePage,
  })),
);
const WritingSectionPage = lazy(() =>
  import('../features/writing/WritingSectionPage').then((m) => ({
    default: m.WritingSectionPage,
  })),
);
const WritingAttemptPage = lazy(() =>
  import('../features/writing/WritingAttemptPage').then((m) => ({
    default: m.WritingAttemptPage,
  })),
);
const SpeakingPracticePage = lazy(() =>
  import('../features/speaking/SpeakingPracticePage').then((m) => ({
    default: m.SpeakingPracticePage,
  })),
);
const SpeakingSectionPage = lazy(() =>
  import('../features/speaking/SpeakingSectionPage').then((m) => ({
    default: m.SpeakingSectionPage,
  })),
);
const SpeakingAttemptPage = lazy(() =>
  import('../features/speaking/SpeakingAttemptPage').then((m) => ({
    default: m.SpeakingAttemptPage,
  })),
);
const VocabularyHome = lazy(() =>
  import('../features/vocabulary/VocabularyHome').then((m) => ({ default: m.VocabularyHome })),
);
const ReviewSession = lazy(() =>
  import('../features/vocabulary/ReviewSession').then((m) => ({ default: m.ReviewSession })),
);
const ProgressPage = lazy(() =>
  import('../features/progress/ProgressPage').then((m) => ({ default: m.ProgressPage })),
);
const MockHome = lazy(() =>
  import('../features/mock/MockHome').then((m) => ({ default: m.MockHome })),
);
const MockStepScreen = lazy(() =>
  import('../features/mock/MockStepScreen').then((m) => ({ default: m.MockStepScreen })),
);
const MockStepPage = lazy(() =>
  import('../features/mock/MockStepPage').then((m) => ({ default: m.MockStepPage })),
);
const SectionResultsPage = lazy(() =>
  import('../features/section/SectionResults').then((m) => ({ default: m.SectionResultsPage })),
);

function RouteFallback() {
  const { t } = useTranslation();
  return <p>{t('practice.loading')}</p>;
}

const COMING_SOON_ITEMS = NAV_ITEMS.filter(
  (i) =>
    ![
      '/',
      '/settings',
      '/reading',
      '/listening',
      '/writing',
      '/speaking',
      '/mediation',
      '/vocabulary',
      '/mock',
      '/progress',
    ].includes(i.path),
);

export function App({
  repos,
  persistent,
  catalog = defaultCatalog,
  vocabulary = defaultVocabulary,
}: {
  repos: Repositories;
  persistent: boolean;
  catalog?: ContentCatalog;
  vocabulary?: Vocabulary;
}) {
  return (
    <RepositoryProvider repos={repos}>
      <ContentProvider catalog={catalog}>
        <VocabularyProvider vocabulary={vocabulary}>
          <SettingsProvider>
            <HashRouter>
              <UpdatePrompt />
              {!persistent && <StorageWarning />}
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route element={<AppLayout />}>
                    <Route index element={<HomePage />} />
                    <Route path="settings" element={<SettingsPage />} />
                    <Route path="reading" element={<ActivityHome activity="reading" />} />
                    <Route path="listening" element={<ActivityHome activity="listening" />} />
                    <Route path="writing" element={<WritingHome />} />
                    <Route path="writing/practice/:taskId" element={<WritingPracticePage />} />
                    <Route path="writing/section" element={<WritingSectionPage />} />
                    <Route path="writing/attempt/:attemptId" element={<WritingAttemptPage />} />
                    <Route path="speaking" element={<SpeakingHome />} />
                    <Route path="speaking/practice/:taskId" element={<SpeakingPracticePage />} />
                    <Route path="speaking/section" element={<SpeakingSectionPage />} />
                    <Route path="speaking/attempt/:attemptId" element={<SpeakingAttemptPage />} />
                    <Route path="mediation" element={<MediationHub />} />
                    <Route path="vocabulary" element={<VocabularyHome />} />
                    <Route path="vocabulary/review" element={<ReviewSession />} />
                    <Route path="mock" element={<MockHome />} />
                    <Route path="progress" element={<ProgressPage />} />
                    <Route path="mock/:mockId" element={<MockStepScreen />} />
                    <Route path="mock/:mockId/step/:index" element={<MockStepPage />} />
                    <Route path=":activity/practice/:taskId" element={<PracticePage />} />
                    <Route
                      path=":activity/practice/:taskId/review/:attemptId"
                      element={<PracticeReviewPage />}
                    />
                    <Route path=":activity/section" element={<SectionPage />} />
                    <Route
                      path=":activity/section/results/:attemptId"
                      element={<SectionResultsPage />}
                    />
                    {COMING_SOON_ITEMS.map((item) => (
                      <Route key={item.path} path={item.path.slice(1)} element={<ComingSoon />} />
                    ))}
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Routes>
              </Suspense>
            </HashRouter>
          </SettingsProvider>
        </VocabularyProvider>
      </ContentProvider>
    </RepositoryProvider>
  );
}
