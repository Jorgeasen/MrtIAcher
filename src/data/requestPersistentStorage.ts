let requested = false;

/** Asks the browser for persistent storage at most once per session; failures are ignored. */
export async function requestPersistentStorage(): Promise<void> {
  if (requested) return;
  requested = true;
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Best effort only.
  }
}

/** Test helper. */
export function resetPersistentStorageRequest(): void {
  requested = false;
}
