import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { SettingsProvider, useSettings } from '../../app/settings/SettingsProvider';
import { ContentProvider } from '../../content/ContentProvider';
import { createContentCatalog } from '../../content/contentCatalog';
import { createVocabulary } from '../../content/vocabulary';
import { VocabularyProvider } from '../../content/VocabularyProvider';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { attempt } from '../../test/progressFixtures';
import { useProgress } from './useProgress';

it('combines attempts and reviews of the target level and recalculates when it changes', async () => {
  const repos = createMemoryRepositories();
  const now = Date.now();
  await repos.attempts.save(
    attempt({ id: 'b1r', activity: 'reading', level: 'B1', sectionMark: 8, finishedAt: now }),
  );
  await repos.attempts.save(
    attempt({ id: 'b2r', activity: 'reading', level: 'B2', sectionMark: 3, finishedAt: now }),
  );
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>
      <ContentProvider catalog={createContentCatalog({})}>
        <VocabularyProvider vocabulary={createVocabulary({})}>
          <SettingsProvider>{children}</SettingsProvider>
        </VocabularyProvider>
      </ContentProvider>
    </RepositoryProvider>
  );
  const { result } = renderHook(() => ({ progress: useProgress(), settings: useSettings() }), {
    wrapper,
  });
  await waitFor(() => expect(result.current.progress.phase).toBe('ready'));
  const b1 = result.current.progress;
  if (b1.phase !== 'ready') throw new Error('not ready');
  expect(b1.level).toBe('B1');
  expect(b1.estimate.result.activities.reading.mark).toBe(8);
  expect(b1.history.reading.map((p) => p.mark)).toEqual([8]);
  expect(b1.streak).toBe(1);

  await act(async () => {
    await result.current.settings.update({ targetLevel: 'B2' });
  });
  await waitFor(() => {
    const p = result.current.progress;
    expect(p.phase === 'ready' && p.level).toBe('B2');
  });
  const b2 = result.current.progress;
  if (b2.phase !== 'ready') throw new Error('not ready');
  expect(b2.estimate.result.activities.reading.mark).toBe(3);
});

it('retrying after only the vocabulary failed does not read the attempts again', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const repos = createMemoryRepositories();
  const listRecent = vi.spyOn(repos.attempts, 'listRecent');
  vi.spyOn(repos.vocab, 'listCards').mockRejectedValueOnce(new Error('broken'));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RepositoryProvider repos={repos}>
      <ContentProvider catalog={createContentCatalog({})}>
        <VocabularyProvider vocabulary={createVocabulary({})}>
          <SettingsProvider>{children}</SettingsProvider>
        </VocabularyProvider>
      </ContentProvider>
    </RepositoryProvider>
  );
  const { result } = renderHook(() => useProgress(), { wrapper });
  await waitFor(() => expect(result.current.phase).toBe('error'));
  const reads = listRecent.mock.calls.length;
  const view = result.current;
  if (view.phase !== 'error') throw new Error('no error');
  act(() => view.retry());
  await waitFor(() => expect(result.current.phase).toBe('ready'));
  expect(listRecent.mock.calls.length).toBe(reads);
});
