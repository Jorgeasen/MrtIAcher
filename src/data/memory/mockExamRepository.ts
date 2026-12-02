import { isOpenMock, newestMocks, sanitizeMockExam, type MockExam } from '../mockExams';
import type { MockExamRepository } from '../mockExams';
import { requireValid } from '../vocab';

export function createMemoryMockExamRepository(): MockExamRepository {
  const mocks = new Map<string, MockExam>();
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
    listRecent: (limit) =>
      Promise.resolve(structuredClone(newestMocks([...mocks.values()], limit))),
  };
}
