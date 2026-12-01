import { render } from '@testing-library/react';
import { App } from '../app/App';
import { createMemoryRepositories } from '../data/memory/createMemoryRepositories';

export function renderApp({ persistent = true }: { persistent?: boolean } = {}) {
  const repos = createMemoryRepositories();
  return { repos, ...render(<App repos={repos} persistent={persistent} />) };
}
