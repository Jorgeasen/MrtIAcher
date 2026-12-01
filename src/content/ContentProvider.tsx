/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, type ReactNode } from 'react';
import type { ContentCatalog } from './contentCatalog';

const ContentContext = createContext<ContentCatalog | null>(null);

export function ContentProvider({
  catalog,
  children,
}: {
  catalog: ContentCatalog;
  children: ReactNode;
}) {
  return <ContentContext.Provider value={catalog}>{children}</ContentContext.Provider>;
}

export function useContent(): ContentCatalog {
  const catalog = useContext(ContentContext);
  if (!catalog) throw new Error('useContent must be used within a ContentProvider');
  return catalog;
}
