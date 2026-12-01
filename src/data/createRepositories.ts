import { createDexieRepositories } from './dexie/createDexieRepositories';
import { MrtIAcherDB } from './dexie/db';
import { createMemoryRepositories } from './memory/createMemoryRepositories';
import type { Repositories } from './repositories';

/** Opens IndexedDB storage; falls back to memory (persistent: false) if unavailable. */
export async function createRepositories(): Promise<{ repos: Repositories; persistent: boolean }> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('indexedDB unavailable');
    const db = new MrtIAcherDB();
    await db.open();
    return { repos: createDexieRepositories(db), persistent: true };
  } catch (error) {
    console.warn('Falling back to in-memory storage', error);
    return { repos: createMemoryRepositories(), persistent: false };
  }
}
