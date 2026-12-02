import { idsToTrim, sanitizeRecording, summaryOf, type RecordingRepository } from '../recordings';
import type { MrtIAcherDB } from './db';

export function createDexieRecordingRepository(db: MrtIAcherDB): RecordingRepository {
  return {
    save: (rec, protectedIds) =>
      db.transaction('rw', db.recordings, async () => {
        await db.recordings.put(rec);
        // Ids ordered by createdAt (ties by id), read from the index so no audio is loaded.
        // Corrupt rows count toward the limit and are trimmed oldest-first like any row.
        const oldestFirst = await db.recordings.orderBy('createdAt').primaryKeys();
        const ids = idsToTrim(
          oldestFirst.map((id) => ({ id })),
          new Set([...protectedIds, rec.id]),
        );
        if (ids.length > 0) await db.recordings.bulkDelete(ids);
      }),
    get: async (id) => sanitizeRecording(await db.recordings.get(id)),
    delete: async (id) => {
      await db.recordings.delete(id);
    },
    listRecent: async (limit) => {
      const rows = await db.recordings
        .orderBy('createdAt')
        .reverse()
        .filter((row) => sanitizeRecording(row) !== undefined)
        .limit(Math.max(0, limit))
        .toArray();
      return rows.map(summaryOf);
    },
  };
}
