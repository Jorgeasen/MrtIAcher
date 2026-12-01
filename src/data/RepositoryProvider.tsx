/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, type ReactNode } from 'react';
import type { Repositories } from './repositories';

const RepositoryContext = createContext<Repositories | null>(null);

export function RepositoryProvider({
  repos,
  children,
}: {
  repos: Repositories;
  children: ReactNode;
}) {
  return <RepositoryContext.Provider value={repos}>{children}</RepositoryContext.Provider>;
}

export function useRepositories(): Repositories {
  const repos = useContext(RepositoryContext);
  if (!repos) throw new Error('useRepositories must be used within a RepositoryProvider');
  return repos;
}
