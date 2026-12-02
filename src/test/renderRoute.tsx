/* eslint-disable react-refresh/only-export-components */
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { SettingsProvider } from '../app/settings/SettingsProvider';
import { ContentProvider } from '../content/ContentProvider';
import { createContentCatalog, type ContentCatalog } from '../content/contentCatalog';
import { createVocabulary, type Vocabulary } from '../content/vocabulary';
import { VocabularyProvider } from '../content/VocabularyProvider';
import { createMemoryRepositories } from '../data/memory/createMemoryRepositories';
import type { Repositories } from '../data/repositories';
import { RepositoryProvider } from '../data/RepositoryProvider';

/** Shows where the app navigated to, for routes whose screen is not under test. */
export function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

/**
 * Renders one screen at `path` inside the app providers. `routes` maps route patterns to elements;
 * any other location shows a LocationProbe, so tests can assert where the screen navigated to.
 */
export function renderRoute({
  path,
  routes,
  catalog = createContentCatalog({}),
  repos = createMemoryRepositories(),
  vocabulary = createVocabulary({}),
}: {
  path: string;
  routes: Record<string, ReactElement>;
  catalog?: ContentCatalog;
  repos?: Repositories;
  vocabulary?: Vocabulary;
}) {
  return {
    repos,
    ...render(
      <RepositoryProvider repos={repos}>
        <ContentProvider catalog={catalog}>
          <VocabularyProvider vocabulary={vocabulary}>
            <SettingsProvider>
              <MemoryRouter initialEntries={[path]}>
                <Routes>
                  {Object.entries(routes).map(([pattern, element]) => (
                    <Route key={pattern} path={pattern} element={element} />
                  ))}
                  <Route path="*" element={<LocationProbe />} />
                </Routes>
              </MemoryRouter>
            </SettingsProvider>
          </VocabularyProvider>
        </ContentProvider>
      </RepositoryProvider>,
    ),
  };
}
