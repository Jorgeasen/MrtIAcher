import { afterEach, expect, it, vi } from 'vitest';
import {
  requestPersistentStorage,
  resetPersistentStorageRequest,
} from './requestPersistentStorage';

function stubStorage(persist: () => Promise<boolean>) {
  Object.defineProperty(navigator, 'storage', { value: { persist }, configurable: true });
}

afterEach(() => {
  resetPersistentStorageRequest();
  Reflect.deleteProperty(navigator, 'storage');
});

it('does not throw when persist rejects', async () => {
  stubStorage(() => Promise.reject(new Error('denied')));
  await expect(requestPersistentStorage()).resolves.toBeUndefined();
});

it('does not throw when the Storage API is missing', async () => {
  await expect(requestPersistentStorage()).resolves.toBeUndefined();
});

it('calls persist at most once per session', async () => {
  const persist = vi.fn(() => Promise.resolve(true));
  stubStorage(persist);
  await requestPersistentStorage();
  await requestPersistentStorage();
  expect(persist).toHaveBeenCalledTimes(1);
});
