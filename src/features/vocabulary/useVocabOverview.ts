import { useCallback, useEffect, useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useDecks, type DecksState } from '../../content/useTaskContent';
import { useRepositories } from '../../data/RepositoryProvider';
import { buildSession } from '../../domain/vocab/session';
import { sessionInputFor, type VocabData } from './vocabData';

export interface VocabOverview {
  /** Undefined while loading. */
  data: VocabData | undefined;
  /** The stored vocabulary could not be read. */
  error: boolean;
  /** Cards for today's session (due + new); undefined while the data or settings load. */
  dueCount: number | undefined;
  /** Reads the stored data again (after a change). */
  reload: () => void;
  /** The decks of the target level, loaded on demand. */
  decks: DecksState;
}

export function useVocabOverview(): VocabOverview {
  const { vocab } = useRepositories();
  const { settings, loaded } = useSettings();
  const decks = useDecks(settings.targetLevel);
  const [data, setData] = useState<VocabData | undefined>();
  const [version, setVersion] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([vocab.listCards(), vocab.listOwnWords()]).then(
      ([cards, ownWords]) => {
        if (!active) return;
        setData({ cards, ownWords, loadedAt: Date.now() });
        setError(false);
      },
      (reason: unknown) => {
        console.error('Could not read the vocabulary', reason);
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [vocab, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  let dueCount: number | undefined;
  if (data && loaded && decks.status === 'ready') {
    const level = settings.targetLevel;
    const session = buildSession(
      sessionInputFor(data, decks.decks, settings.vocab, level, data.loadedAt),
    );
    dueCount = session.due.length + session.fresh.length;
  }
  return { data, error, dueCount, reload, decks };
}

/** Cards for today's vocabulary session; undefined while loading. */
export function useDueCount(): number | undefined {
  return useVocabOverview().dueCount;
}
