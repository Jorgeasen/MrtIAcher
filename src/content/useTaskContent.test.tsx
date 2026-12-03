import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fixtureFiles } from '../test/fixtures/content';
import { deckFixture } from '../test/fixtures/vocabulary/decks';
import {
  createContentCatalog,
  createLazyContentCatalog,
  type ContentCatalog,
} from './contentCatalog';
import { ContentProvider } from './ContentProvider';
import { useDecks, useTaskContent } from './useTaskContent';
import { createVocabulary, type Vocabulary } from './vocabulary';
import { VocabularyProvider } from './VocabularyProvider';

const ID = 'b1-reading-matching-0001';
const PATH = `/content/b1/reading/${ID}.json`;

function wrapper(catalog: ContentCatalog, vocabulary: Vocabulary = createVocabulary({})) {
  return ({ children }: { children: ReactNode }) => (
    <ContentProvider catalog={catalog}>
      <VocabularyProvider vocabulary={vocabulary}>{children}</VocabularyProvider>
    </ContentProvider>
  );
}

/** A catalog with one task whose loader fails the first time. */
function flakyCatalog() {
  const ref = createContentCatalog(fixtureFiles).findRef(ID);
  if (!ref) throw new Error('fixture');
  let calls = 0;
  const catalog = createLazyContentCatalog({
    index: [ref],
    loaders: {
      [PATH]: () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(new Error('Failed to fetch'))
          : Promise.resolve(fixtureFiles[PATH]);
      },
    },
  });
  return { catalog, calls: () => calls };
}

describe('useTaskContent', () => {
  it('loads the tasks, then is ready', async () => {
    const catalog = createContentCatalog(fixtureFiles);
    const { result } = renderHook(() => useTaskContent([ID]), { wrapper: wrapper(catalog) });
    expect(result.current.status).toBe('loading');
    expect(result.current.tasks.get(ID)).toBeUndefined();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.tasks.get(ID)?.id).toBe(ID);
  });

  it('is ready on the first render when the tasks were loaded before', async () => {
    const catalog = createContentCatalog(fixtureFiles);
    await catalog.load(ID);
    const { result } = renderHook(() => useTaskContent([ID]), { wrapper: wrapper(catalog) });
    expect(result.current.status).toBe('ready');
    expect(result.current.tasks.get(ID)?.id).toBe(ID);
  });

  it('is ready with nothing for ids the index does not know', () => {
    const catalog = createContentCatalog(fixtureFiles);
    const { result } = renderHook(() => useTaskContent(['nope-0001']), {
      wrapper: wrapper(catalog),
    });
    expect(result.current.status).toBe('ready');
    expect(result.current.tasks.get('nope-0001')).toBeUndefined();
  });

  it('reports an error and loads again on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { catalog, calls } = flakyCatalog();
    const { result } = renderHook(() => useTaskContent([ID]), { wrapper: wrapper(catalog) });
    await waitFor(() => expect(result.current.status).toBe('error'));
    act(() => result.current.retry());
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(calls()).toBe(2);
    expect(result.current.tasks.get(ID)?.id).toBe(ID);
  });
});

describe('useDecks', () => {
  it('loads the decks of the level', async () => {
    const vocabulary = createVocabulary({
      '/content/b1/vocabulary/b1-vocabulary-deck-0001.json': deckFixture(),
    });
    const { result } = renderHook(() => useDecks('B1'), {
      wrapper: wrapper(createContentCatalog({}), vocabulary),
    });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.decks.map((d) => d.id)).toEqual(['b1-vocabulary-deck-0001']);
  });
});
