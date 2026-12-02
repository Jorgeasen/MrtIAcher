import { useCallback, useEffect, useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useVocabulary } from '../../content/VocabularyProvider';
import { useRepositories } from '../../data/RepositoryProvider';
import { buildSession } from '../../domain/vocab/session';
import { sessionInputFor, type VocabData } from './vocabData';

export interface VocabOverview {
  /** Undefined while loading. */
  data: VocabData | undefined;
  /** Cards for today's session (due + new); undefined while the data or settings load. */
  dueCount: number | undefined;
  /** Reads the stored data again (after a change). */
  reload: () => void;
}

export function useVocabOverview(): VocabOverview {
  const { vocab } = useRepositories();
  const { settings, loaded } = useSettings();
  const vocabulary = useVocabulary();
  const [data, setData] = useState<VocabData | undefined>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([vocab.listCards(), vocab.listOwnWords()]).then(
      ([cards, ownWords]) => {
        if (active) setData({ cards, ownWords, loadedAt: Date.now() });
      },
      (error: unknown) => console.error('Could not read the vocabulary', error),
    );
    return () => {
      active = false;
    };
  }, [vocab, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  let dueCount: number | undefined;
  if (data && loaded) {
    const level = settings.targetLevel;
    const session = buildSession(
      sessionInputFor(data, vocabulary.getDecks(level), settings.vocab, level, data.loadedAt),
    );
    dueCount = session.due.length + session.fresh.length;
  }
  return { data, dueCount, reload };
}

/** Cards for today's vocabulary session; undefined while loading. */
export function useDueCount(): number | undefined {
  return useVocabOverview().dueCount;
}
