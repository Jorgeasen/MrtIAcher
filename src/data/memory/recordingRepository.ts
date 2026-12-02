import {
  compareOldestFirst,
  idsToTrim,
  summaryOf,
  type Recording,
  type RecordingRepository,
} from '../recordings';

function copy(rec: Recording): Recording {
  return { ...rec, data: rec.data.slice(0) };
}

export function createMemoryRecordingRepository(): RecordingRepository {
  const recordings = new Map<string, Recording>();
  return {
    save: (rec, protectedIds) => {
      recordings.set(rec.id, copy(rec));
      const oldestFirst = [...recordings.values()].sort(compareOldestFirst);
      for (const id of idsToTrim(oldestFirst, new Set([...protectedIds, rec.id]))) {
        recordings.delete(id);
      }
      return Promise.resolve();
    },
    get: (id) => {
      const found = recordings.get(id);
      return Promise.resolve(found ? copy(found) : undefined);
    },
    delete: (id) => {
      recordings.delete(id);
      return Promise.resolve();
    },
    listRecent: (limit) =>
      Promise.resolve(
        [...recordings.values()]
          .sort(compareOldestFirst)
          .reverse()
          .slice(0, Math.max(0, limit))
          .map(summaryOf),
      ),
  };
}
