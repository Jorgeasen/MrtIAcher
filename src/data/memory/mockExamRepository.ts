import { isOpenMock, newestMocks, sanitizeMockExam, type MockExam } from '../mockExams';
import type { MockExamRepository } from '../mockExams';
import { requireValid } from '../vocab';

export function createMemoryMockExamRepository(
  mocks: Map<string, MockExam> = new Map(),
): MockExamRepository {
  return {
    save: (mock) =>
      new Promise((resolve) => {
        const clean = requireValid(mock, sanitizeMockExam, 'mock exam');
        mocks.set(clean.id, clean);
        resolve();
      }),
    get: (id) => {
      const found = mocks.get(id);
      return Promise.resolve(found ? structuredClone(found) : undefined);
    },
    getOpen: () => {
      const found = newestMocks([...mocks.values()].filter(isOpenMock), 1)[0];
      return Promise.resolve(found ? structuredClone(found) : undefined);
    },
    listRecent: (limit, level) =>
      Promise.resolve(
        structuredClone(
          newestMocks(
            [...mocks.values()].filter((m) => level === undefined || m.level === level),
            limit,
          ),
        ),
      ),
  };
}
