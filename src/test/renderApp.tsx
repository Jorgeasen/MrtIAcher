import { render } from '@testing-library/react';
import { App } from '../app/App';
import { createContentCatalog, type ContentCatalog } from '../content/contentCatalog';
import { createMemoryRepositories } from '../data/memory/createMemoryRepositories';
import type { Repositories } from '../data/repositories';

export function renderApp({
  persistent = true,
  catalog = createContentCatalog({}),
  repos = createMemoryRepositories(),
}: { persistent?: boolean; catalog?: ContentCatalog; repos?: Repositories } = {}) {
  return { repos, ...render(<App repos={repos} persistent={persistent} catalog={catalog} />) };
}
