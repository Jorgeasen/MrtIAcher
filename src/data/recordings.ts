/** A speaking recording kept on the device. The audio is stored as bytes (not a Blob) for portability. */
export interface Recording {
  id: string;
  attemptId: string;
  createdAt: number; // epoch ms
  mimeType: string;
  durationMs: number;
  data: ArrayBuffer;
}

export type RecordingSummary = Omit<Recording, 'data'>;

/** Soft limit: saving beyond it deletes the oldest recordings that are not protected. */
export const RECORDING_LIMIT = 20;

export interface RecordingRepository {
  /**
   * Upsert, then trim to RECORDING_LIMIT deleting the oldest first. Ids in `protectedIds`
   * and the saved recording itself are never deleted, so the limit may be exceeded.
   */
  save(rec: Recording, protectedIds: readonly string[]): Promise<void>;
  get(id: string): Promise<Recording | undefined>;
  delete(id: string): Promise<void>;
  /** Without `data`, newest first (by createdAt). */
  listRecent(limit: number): Promise<RecordingSummary[]>;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Cross-realm safe (IndexedDB may hand back an ArrayBuffer from another realm). */
function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

/** Corrupt rows return undefined and are ignored by the repositories. */
export function sanitizeRecording(raw: unknown): Recording | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    typeof r.attemptId !== 'string' ||
    !isFiniteNumber(r.createdAt) ||
    typeof r.mimeType !== 'string' ||
    !isFiniteNumber(r.durationMs) ||
    !isArrayBuffer(r.data)
  ) {
    return undefined;
  }
  return raw as Recording;
}

export function summaryOf(rec: Recording): RecordingSummary {
  return {
    id: rec.id,
    attemptId: rec.attemptId,
    createdAt: rec.createdAt,
    mimeType: rec.mimeType,
    durationMs: rec.durationMs,
  };
}

/** Oldest first; ties broken by id so both implementations agree. */
export function compareOldestFirst(
  a: Pick<Recording, 'id' | 'createdAt'>,
  b: Pick<Recording, 'id' | 'createdAt'>,
): number {
  return a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Ids to delete so that at most RECORDING_LIMIT remain, skipping protected ones. */
export function idsToTrim(
  oldestFirst: readonly Pick<Recording, 'id'>[],
  protectedIds: ReadonlySet<string>,
): string[] {
  let excess = oldestFirst.length - RECORDING_LIMIT;
  const ids: string[] = [];
  for (const { id } of oldestFirst) {
    if (excess <= 0) break;
    if (protectedIds.has(id)) continue;
    ids.push(id);
    excess -= 1;
  }
  return ids;
}
