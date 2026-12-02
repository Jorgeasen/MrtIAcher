import { describe, expect, it } from 'vitest';
import { RECORDING_LIMIT, type Recording, type RecordingRepository } from './recordings';

export function makeRecording(
  id: string,
  createdAt: number,
  bytes: number[] = [1, 2, 3],
): Recording {
  return {
    id,
    attemptId: `attempt-${id}`,
    createdAt,
    mimeType: 'audio/webm',
    durationMs: 1000 + createdAt,
    data: new Uint8Array(bytes).buffer,
  };
}

function bytesOf(recording: Recording | undefined): number[] | undefined {
  return recording ? [...new Uint8Array(recording.data)] : undefined;
}

export function runRecordingRepositoryContract(
  name: string,
  makeRepo: () => Promise<RecordingRepository>,
): void {
  describe(`RecordingRepository contract: ${name}`, () => {
    it('saves and gets a recording with the same bytes', async () => {
      const repo = await makeRepo();
      const rec = makeRecording('r1', 10, [0, 127, 255, 4]);
      await repo.save(rec, []);
      const found = await repo.get('r1');
      expect(found?.mimeType).toBe('audio/webm');
      expect(found?.durationMs).toBe(1010);
      expect(found?.attemptId).toBe('attempt-r1');
      expect(bytesOf(found)).toEqual([0, 127, 255, 4]);
      expect(await repo.get('missing')).toBeUndefined();
    });

    it('keeps at most RECORDING_LIMIT, deleting the oldest', async () => {
      expect(RECORDING_LIMIT).toBe(20);
      const repo = await makeRepo();
      for (let i = 1; i <= 21; i += 1) await repo.save(makeRecording(`r${i}`, i * 100), []);
      const recent = await repo.listRecent(100);
      expect(recent).toHaveLength(20);
      expect(await repo.get('r1')).toBeUndefined();
      expect(await repo.get('r2')).toBeDefined();
      expect(await repo.get('r21')).toBeDefined();
    });

    it('never deletes protected ids; the next oldest goes instead', async () => {
      const repo = await makeRepo();
      for (let i = 1; i <= 20; i += 1) await repo.save(makeRecording(`r${i}`, i * 100), []);
      await repo.save(makeRecording('r21', 2100), ['r1']);
      expect(await repo.get('r1')).toBeDefined();
      expect(await repo.get('r2')).toBeUndefined();
      expect(await repo.listRecent(100)).toHaveLength(20);
    });

    it('listRecent omits data, is newest first and respects limit', async () => {
      const repo = await makeRepo();
      await repo.save(makeRecording('old', 100), []);
      await repo.save(makeRecording('new', 300), []);
      await repo.save(makeRecording('mid', 200), []);
      const recent = await repo.listRecent(2);
      expect(recent.map((r) => r.id)).toEqual(['new', 'mid']);
      expect(recent[0]).toEqual({
        id: 'new',
        attemptId: 'attempt-new',
        createdAt: 300,
        mimeType: 'audio/webm',
        durationMs: 1300,
      });
      expect('data' in recent[0]!).toBe(false);
    });

    it('deletes a recording and upserts on the same id', async () => {
      const repo = await makeRepo();
      await repo.save(makeRecording('r1', 100, [1]), []);
      await repo.save(makeRecording('r1', 200, [2]), []);
      expect(bytesOf(await repo.get('r1'))).toEqual([2]);
      expect(await repo.listRecent(10)).toHaveLength(1);
      await repo.delete('r1');
      expect(await repo.get('r1')).toBeUndefined();
      await repo.delete('missing');
    });
  });
}
