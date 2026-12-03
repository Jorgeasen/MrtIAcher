import { describe, expect, it } from 'vitest';
import { sanitizeMockExam, type MockExam, type MockExamRepository } from './mockExams';

export function makeMockExam(overrides: Partial<MockExam> & { id: string }): MockExam {
  return {
    level: 'B1',
    startedAt: 1000,
    status: 'written',
    steps: [
      { activity: 'reading' },
      { activity: 'listening' },
      { activity: 'writing' },
      { activity: 'speaking' },
    ],
    current: 0,
    ...overrides,
  };
}

export function runMockExamRepositoryContract(
  name: string,
  makeRepo: () => Promise<MockExamRepository>,
): void {
  describe(`MockExamRepository contract: ${name}`, () => {
    it('saves and gets a mock exam, and upserts on the same id', async () => {
      const repo = await makeRepo();
      const mock = makeMockExam({
        id: 'm1',
        steps: [
          { activity: 'reading', attemptId: 'a1' },
          { activity: 'listening' },
          { activity: 'writing' },
          { activity: 'speaking', absent: true },
        ],
      });
      await repo.save(mock);
      expect(await repo.get('m1')).toEqual(mock);
      const done: MockExam = { ...mock, status: 'completed', current: 3, finishedAt: 9000 };
      await repo.save(done);
      expect(await repo.get('m1')).toEqual(done);
      expect(await repo.get('missing')).toBeUndefined();
    });

    it('getOpen returns an open mock and ignores completed and abandoned ones', async () => {
      const repo = await makeRepo();
      await repo.save(makeMockExam({ id: 'done', status: 'completed', finishedAt: 5 }));
      await repo.save(makeMockExam({ id: 'gone', status: 'abandoned', finishedAt: 5 }));
      expect(await repo.getOpen()).toBeUndefined();
      await repo.save(makeMockExam({ id: 'pending', status: 'oral-pending', current: 2 }));
      expect((await repo.getOpen())?.id).toBe('pending');
    });

    it('listRecent returns the newest first and respects the limit', async () => {
      const repo = await makeRepo();
      await repo.save(makeMockExam({ id: 'old', startedAt: 100 }));
      await repo.save(makeMockExam({ id: 'new', startedAt: 300 }));
      await repo.save(makeMockExam({ id: 'mid', startedAt: 200, status: 'completed' }));
      expect((await repo.listRecent(10)).map((m) => m.id)).toEqual(['new', 'mid', 'old']);
      expect((await repo.listRecent(2)).map((m) => m.id)).toEqual(['new', 'mid']);
      expect(await repo.listRecent(0)).toEqual([]);
    });

    it('listRecent can keep only one level, applying the limit after filtering', async () => {
      const repo = await makeRepo();
      await repo.save(makeMockExam({ id: 'b1-old', startedAt: 100 }));
      await repo.save(makeMockExam({ id: 'b2-a', level: 'B2', startedAt: 200 }));
      await repo.save(makeMockExam({ id: 'b2-b', level: 'B2', startedAt: 300 }));
      await repo.save(makeMockExam({ id: 'b1-new', startedAt: 400 }));
      expect((await repo.listRecent(10, 'B1')).map((m) => m.id)).toEqual(['b1-new', 'b1-old']);
      expect((await repo.listRecent(1, 'B2')).map((m) => m.id)).toEqual(['b2-b']);
    });

    it('returns copies, not live objects', async () => {
      const repo = await makeRepo();
      const mock = makeMockExam({ id: 'm1' });
      await repo.save(mock);
      mock.steps[0]!.attemptId = 'x';
      const stored = await repo.get('m1');
      expect(stored?.steps[0]?.attemptId).toBeUndefined();
      stored!.steps[0]!.attemptId = 'y';
      expect((await repo.get('m1'))?.steps[0]?.attemptId).toBeUndefined();
    });

    it('rejects an invalid mock exam without storing it', async () => {
      const repo = await makeRepo();
      await expect(
        repo.save(makeMockExam({ id: 'bad', status: 'weird' as MockExam['status'] })),
      ).rejects.toThrow();
      expect(await repo.get('bad')).toBeUndefined();
    });
  });

  describe(`sanitizeMockExam (${name})`, () => {
    const good = makeMockExam({ id: 'm1', finishedAt: 5 });

    it('keeps a valid mock exam', () => {
      expect(sanitizeMockExam(good)).toEqual(good);
    });

    it('rejects unknown statuses, invalid step activities and a current out of range', () => {
      expect(sanitizeMockExam({ ...good, status: 'weird' })).toBeUndefined();
      expect(sanitizeMockExam({ ...good, level: 'C1' })).toBeUndefined();
      expect(
        sanitizeMockExam({ ...good, steps: [{ activity: 'mediation' }, ...good.steps.slice(1)] }),
      ).toBeUndefined();
      expect(
        sanitizeMockExam({ ...good, steps: [{ activity: 'reading', absent: 'y' }] }),
      ).toBeUndefined();
      expect(sanitizeMockExam({ ...good, current: 4 })).toBeUndefined();
      expect(sanitizeMockExam({ ...good, current: -1 })).toBeUndefined();
      expect(sanitizeMockExam({ ...good, current: 1.5 })).toBeUndefined();
      expect(sanitizeMockExam({ ...good, startedAt: Number.NaN })).toBeUndefined();
      expect(sanitizeMockExam({ ...good, finishedAt: 'x' })).toBeUndefined();
      expect(sanitizeMockExam(null)).toBeUndefined();
      expect(sanitizeMockExam('x')).toBeUndefined();
    });
  });
}
