/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, type ReactNode } from 'react';
import type { Vocabulary } from './vocabulary';

const VocabularyContext = createContext<Vocabulary | null>(null);

/** Provides the vocabulary decks (the app passes the bundled ones; tests inject fixtures). */
export function VocabularyProvider({
  vocabulary,
  children,
}: {
  vocabulary: Vocabulary;
  children: ReactNode;
}) {
  return <VocabularyContext.Provider value={vocabulary}>{children}</VocabularyContext.Provider>;
}

export function useVocabulary(): Vocabulary {
  const vocabulary = useContext(VocabularyContext);
  if (!vocabulary) throw new Error('useVocabulary must be used within a VocabularyProvider');
  return vocabulary;
}
