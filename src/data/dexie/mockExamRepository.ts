import { isOpenMock, newestMocks, sanitizeMockExam, type MockExamRepository } from '../mockExams';
import { requireValid } from '../vocab';
import type { MrtIAcherDB } from './db';

export function createDexieMockExamRepository(db: MrtIAcherDB): MockExamRepository {
  // Corrupt rows are skipped.
  const all = async () =>
    (await db.mockExams.toArray()).flatMap((row) => sanitizeMockExam(row) ?? []);
  return {
    save: async (mock) => {
      await db.mockExams.put(requireValid(mock, sanitizeMockExam, 'mock exam'));
    },
    get: async (id) => sanitizeMockExam(await db.mockExams.get(id)),
    getOpen: async () => newestMocks((await all()).filter(isOpenMock), 1)[0],
    listRecent: async (limit, level) =>
      newestMocks(
        (await all()).filter((m) => level === undefined || m.level === level),
        limit,
      ),
  };
}
