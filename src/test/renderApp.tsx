import { render } from '@testing-library/react';
import { App } from '../app/App';
import { createContentCatalog, type ContentCatalog } from '../content/contentCatalog';
import { createMemoryRepositories } from '../data/memory/createMemoryRepositories';

export function renderApp({
  persistent = true,
  catalog = createContentCatalog({}),
}: { persistent?: boolean; catalog?: ContentCatalog } = {}) {
  const repos = createMemoryRepositories();
  return { repos, ...render(<App repos={repos} persistent={persistent} catalog={catalog} />) };
}
