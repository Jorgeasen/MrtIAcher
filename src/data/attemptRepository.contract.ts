import { describe, expect, it } from 'vitest';
import type { Attempt, AttemptRepository } from './attempts';

export function makeAttempt(overrides: Partial<Attempt> & { id: string }): Attempt {
  return {
    mode: 'task',
    level: 'B1',
    activity: 'reading',
    status: 'completed',
    startedAt: 1000,
    finishedAt: 2000,
    tasks: [{ taskId: `task-${overrides.id}`, answers: {}, plays: 0 }],
    ...overrides,
  };
}

function completed(
  id: string,
  finishedAt: number,
  taskIds: string[],
  activity: Attempt['activity'] = 'reading',
): Attempt {
  return makeAttempt({
    id,
    activity,
    status: 'completed',
    finishedAt,
    tasks: taskIds.map((taskId) => ({ taskId, answers: {}, plays: 0 })),
  });
}

export function runAttemptRepositoryContract(
  name: string,
  makeRepo: () => Promise<AttemptRepository>,
): void {
  describe(`AttemptRepository contract: ${name}`, () => {
    it('saves and gets an attempt, and upserts on the same id', async () => {
      const repo = await makeRepo();
      const attempt = makeAttempt({ id: 'a1', status: 'in-progress', finishedAt: undefined });
      await repo.save(attempt);
      expect(await repo.get('a1')).toEqual(attempt);
      const done: Attempt = { ...attempt, status: 'completed', finishedAt: 5000 };
      await repo.save(done);
      expect(await repo.get('a1')).toEqual(done);
      expect(await repo.get('missing')).toBeUndefined();
    });

    it('getInProgress only returns in-progress attempts of that activity', async () => {
      const repo = await makeRepo();
      await repo.save(makeAttempt({ id: 'done', status: 'completed' }));
      await repo.save(makeAttempt({ id: 'gone', status: 'abandoned' }));
      await repo.save(makeAttempt({ id: 'listen', activity: 'listening', status: 'in-progress' }));
      expect(await repo.getInProgress('reading')).toBeUndefined();
      await repo.save(makeAttempt({ id: 'live', status: 'in-progress', finishedAt: undefined }));
      expect((await repo.getInProgress('reading'))?.id).toBe('live');
      expect((await repo.getInProgress('listening'))?.id).toBe('listen');
    });

    it('getInProgress ignores mock attempts; getInProgressForMock finds them by mock and activity', async () => {
      const repo = await makeRepo();
      await repo.save(
        makeAttempt({ id: 'mock', status: 'in-progress', mockExamId: 'm1', finishedAt: undefined }),
      );
      expect(await repo.getInProgress('reading')).toBeUndefined();
      await repo.save(makeAttempt({ id: 'loose', status: 'in-progress', finishedAt: undefined }));
      expect((await repo.getInProgress('reading'))?.id).toBe('loose');
      expect((await repo.getInProgressForMock('m1', 'reading'))?.id).toBe('mock');
      expect(await repo.getInProgressForMock('m1', 'listening')).toBeUndefined();
      expect(await repo.getInProgressForMock('m2', 'reading')).toBeUndefined();
      await repo.save(makeAttempt({ id: 'mock', status: 'completed', mockExamId: 'm1' }));
      expect(await repo.getInProgressForMock('m1', 'reading')).toBeUndefined();
    });

    it('keeps mockExamId on a round trip and reads an attempt without it as before', async () => {
      const repo = await makeRepo();
      const withMock = makeAttempt({ id: 'a', mockExamId: 'm1' });
      const without = makeAttempt({ id: 'b' });
      await repo.save(withMock);
      await repo.save(without);
      expect(await repo.get('a')).toEqual(withMock);
      expect(await repo.get('b')).toEqual(without);
      expect((await repo.get('b'))?.mockExamId).toBeUndefined();
    });

    it('listRecent returns completed attempts newest first by finishedAt and respects limit', async () => {
      const repo = await makeRepo();
      await repo.save(completed('old', 1000, ['t1']));
      await repo.save(completed('new', 3000, ['t2']));
      await repo.save(completed('mid', 2000, ['t3']));
      await repo.save(makeAttempt({ id: 'live', status: 'in-progress', finishedAt: undefined }));
      await repo.save(completed('other', 9000, ['t9'], 'listening'));
      expect((await repo.listRecent('reading', 10)).map((a) => a.id)).toEqual([
        'new',
        'mid',
        'old',
      ]);
      expect((await repo.listRecent('reading', 2)).map((a) => a.id)).toEqual(['new', 'mid']);
    });

    it('recentTaskIds is newest-first (index 0 = most recent) and has no duplicates', async () => {
      const repo = await makeRepo();
      await repo.save(completed('a', 1000, ['oldest', 'shared']));
      await repo.save(completed('b', 2000, ['middle', 'shared']));
      await repo.save(completed('c', 3000, ['newest-1', 'newest-2']));
      await repo.save(
        makeAttempt({
          id: 'live',
          status: 'in-progress',
          tasks: [{ taskId: 'live-task', answers: {}, plays: 0 }],
        }),
      );
      await repo.save(
        makeAttempt({
          id: 'gone',
          status: 'abandoned',
          finishedAt: 4000,
          tasks: [{ taskId: 'gone-task', answers: {}, plays: 0 }],
        }),
      );
      expect(await repo.recentTaskIds('reading', 10)).toEqual([
        'newest-1',
        'newest-2',
        'middle',
        'shared',
        'oldest',
      ]);
    });

    it('recentTaskIds respects the limit', async () => {
      const repo = await makeRepo();
      await repo.save(completed('a', 1000, ['t1']));
      await repo.save(completed('b', 2000, ['t2']));
      await repo.save(completed('c', 3000, ['t3']));
      expect(await repo.recentTaskIds('reading', 2)).toEqual(['t3', 't2']);
    });

    it('recentTaskIds without a limit returns every completed task id', async () => {
      const repo = await makeRepo();
      for (let i = 0; i < 12; i++) await repo.save(completed(`a${i}`, 1000 + i, [`t${i}`]));
      const ids = await repo.recentTaskIds('reading');
      expect(ids).toHaveLength(12);
      expect(ids[0]).toBe('t11');
      expect(ids[11]).toBe('t0');
    });

    it('recentTaskIds ignores abandoned attempts', async () => {
      const repo = await makeRepo();
      await repo.save(
        makeAttempt({
          id: 'gone',
          status: 'abandoned',
          finishedAt: 5000,
          tasks: [{ taskId: 't-x', answers: {}, plays: 0 }],
        }),
      );
      await repo.save(completed('done', 1000, ['t-y']));
      expect(await repo.recentTaskIds('reading')).toEqual(['t-y']);
    });

    it('stores writing attempts with text and grading and finds them by activity', async () => {
      const repo = await makeRepo();
      const task = {
        taskId: 'b1-writing-email-0001',
        answers: {},
        plays: 0,
        text: 'Hi Sam',
        medium: 'typed' as const,
        grading: {
          status: 'graded' as const,
          marks: { 'task-fulfilment': 7 as const },
          feedback: 'ok',
          source: 'manual' as const,
          gradedAt: 9,
        },
      };
      const live = makeAttempt({
        id: 'wlive',
        activity: 'writing',
        status: 'in-progress',
        finishedAt: undefined,
        tasks: [{ ...task, taskId: 'live-task' }],
      });
      const done = makeAttempt({
        id: 'wdone',
        activity: 'writing',
        finishedAt: 7000,
        tasks: [task],
      });
      await repo.save(live);
      await repo.save(done);
      await repo.save(makeAttempt({ id: 'rd', finishedAt: 8000 }));
      expect(await repo.get('wdone')).toEqual(done);
      expect(await repo.getInProgress('writing')).toEqual(live);
      expect((await repo.listRecent('writing', 10)).map((a) => a.id)).toEqual(['wdone']);
      expect(await repo.recentTaskIds('writing', 10)).toEqual(['b1-writing-email-0001']);
    });
  });
}
