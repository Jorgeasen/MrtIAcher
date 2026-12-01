import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { initI18n } from '../../i18n';
import { fixtureFiles } from '../../test/fixtures/content';
import { renderApp } from '../../test/renderApp';

const catalog = createContentCatalog(fixtureFiles);

async function renderResults(language: 'en' | 'es') {
  const repos = createMemoryRepositories();
  await repos.attempts.save({
    id: 's1',
    mode: 'section',
    level: 'B1',
    activity: 'reading',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    sectionMark: 6.94,
    tasks: [],
  });
  await initI18n(language);
  window.location.hash = '#/reading/section/results/s1';
  renderApp({ catalog, repos });
}

it('formats the section mark with the UI language', async () => {
  await renderResults('es');
  expect(await screen.findByText('Nota: 6,9 / 10')).toBeInTheDocument();
});

it('uses a decimal point in English', async () => {
  await renderResults('en');
  expect(await screen.findByText('Mark: 6.9 / 10')).toBeInTheDocument();
});
