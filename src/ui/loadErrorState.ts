/** A failure this soon after pressing Retry counts as "the retry failed too". */
const RETRY_WINDOW_MS = 60_000;
let lastRetryAt = Number.NEGATIVE_INFINITY;

export function markRetry() {
  lastRetryAt = Date.now();
}

export function retryRecently() {
  return Date.now() - lastRetryAt < RETRY_WINDOW_MS;
}

/** Test helper: forget earlier retries. */
export function resetLoadErrorRetries() {
  lastRetryAt = Number.NEGATIVE_INFINITY;
}
