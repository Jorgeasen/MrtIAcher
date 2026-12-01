import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRepositories } from './createRepositories';
import { DEFAULT_SETTINGS } from './settings';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createRepositories', () => {
  it('falls back to memory when indexedDB is missing', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const { repos, persistent } = await createRepositories();
    expect(persistent).toBe(false);
    expect(await repos.settings.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back to memory when opening Dexie fails', async () => {
    vi.spyOn(Dexie.prototype, 'open').mockRejectedValue(new Error('blocked'));
    const { repos, persistent } = await createRepositories();
    expect(persistent).toBe(false);
    expect(await repos.settings.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('is persistent when Dexie opens', async () => {
    const { persistent } = await createRepositories();
    expect(persistent).toBe(true);
  });
});
