import { useEffect, useMemo, useState } from 'react';
import type { Level } from '../domain/types';
import type { AnyTaskContent, ContentCatalog, TaskLookup } from './contentCatalog';
import { taskLookup } from './contentCatalog';
import { useContent } from './ContentProvider';
import type { Vocabulary, VocabularyDeck } from './vocabulary';
import { useVocabulary } from './VocabularyProvider';

export type LoadStatus = 'loading' | 'ready' | 'error';

export interface TaskContentState {
  /** `ready` once every known id is loaded; an id the index does not know stays undefined. */
  status: LoadStatus;
  /** The loaded tasks (empty until `ready`). */
  tasks: TaskLookup;
  /** After an error: try to load again. */
  retry: () => void;
}

const EMPTY = taskLookup([]);

/** Every known id already loaded: its tasks, with no request. Undefined if any is missing. */
function fromCache(catalog: ContentCatalog, ids: readonly string[]): TaskLookup | undefined {
  const tasks: AnyTaskContent[] = [];
  for (const id of ids) {
    if (!catalog.findRef(id)) continue;
    const task = catalog.peek(id);
    if (!task) return undefined;
    tasks.push(task);
  }
  return taskLookup(tasks);
}

interface Outcome<K> {
  key: K;
  attempt: number;
  status: 'ready' | 'error';
}

/**
 * Loads the tasks `ids` (any level) on demand. Tasks loaded before are ready on the first render,
 * so a screen that opens right after loading them never flashes a loading state.
 */
export function useTaskContent(ids: readonly string[]): TaskContentState {
  const catalog = useContent();
  const key = ids.join('\n');
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome<string> & { catalog: ContentCatalog }>();
  const settled =
    outcome?.key === key && outcome.catalog === catalog && outcome.attempt === attempt
      ? outcome.status
      : undefined;
  const cached = useMemo(
    () => fromCache(catalog, key === '' ? [] : key.split('\n')),
    // `settled` changes once the loads end: the cache is read again then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, key, settled],
  );
  const needsLoad = cached === undefined;

  useEffect(() => {
    if (!needsLoad) return;
    let active = true;
    const list = key === '' ? [] : key.split('\n');
    Promise.all(list.map((id) => catalog.load(id))).then(
      () => {
        if (active) setOutcome({ key, catalog, attempt, status: 'ready' });
      },
      (error: unknown) => {
        console.error('Could not load the content', error);
        if (active) setOutcome({ key, catalog, attempt, status: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [catalog, key, attempt, needsLoad]);

  const retry = () => setAttempt((n) => n + 1);
  if (cached) return { status: 'ready', tasks: cached, retry };
  return { status: settled === 'error' ? 'error' : 'loading', tasks: EMPTY, retry };
}

export interface DecksState {
  status: LoadStatus;
  /** The decks of the level (empty until `ready`). */
  decks: VocabularyDeck[];
  retry: () => void;
}

const NO_DECKS: VocabularyDeck[] = [];

/** Loads the vocabulary decks of `level` on demand (ready at once if they were loaded before). */
export function useDecks(level: Level): DecksState {
  const vocabulary = useVocabulary();
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome<Level> & { vocabulary: Vocabulary }>();
  const settled =
    outcome?.key === level && outcome.vocabulary === vocabulary && outcome.attempt === attempt
      ? outcome.status
      : undefined;
  const cached = useMemo(
    () => vocabulary.peekDecks(level),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vocabulary, level, settled],
  );
  const needsLoad = cached === undefined;

  useEffect(() => {
    if (!needsLoad) return;
    let active = true;
    vocabulary.loadDecks(level).then(
      () => {
        if (active) setOutcome({ key: level, vocabulary, attempt, status: 'ready' });
      },
      (error: unknown) => {
        console.error('Could not load the vocabulary decks', error);
        if (active) setOutcome({ key: level, vocabulary, attempt, status: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [vocabulary, level, attempt, needsLoad]);

  const retry = () => setAttempt((n) => n + 1);
  if (cached) return { status: 'ready', decks: cached, retry };
  return { status: settled === 'error' ? 'error' : 'loading', decks: NO_DECKS, retry };
}
