import type { Attempt, AttemptActivity, AttemptRepository } from '../../data/attempts';
import type { Level } from '../../domain/types';

/**
 * "Mock mode" of a section page: the section is a step of a mock exam. It is created with
 * `mockExamId` at the mock's level, only the mock's own section in progress is resumed (a loose
 * section in progress of the same activity is left alone), and leaving or handing in goes back to
 * the mock exam instead of the loose results.
 */
export interface MockSectionMode {
  mockExamId: string;
  level: Level;
  /** The header's crumb: where the step sits in the mock exam («Mock exam · activity 1 of 4»). */
  crumb?: string;
  /** Where "Back" goes (the mock exam screen). */
  backPath: string;
  /** The new section attempt was saved. */
  onStarted: (attempt: Attempt) => void;
  /** The section was handed in (the completed attempt is saved). */
  onFinished: (attempt: Attempt) => void;
  /** The section was discarded: back to the mock exam screen. */
  onLeave: () => void;
}

/** The section in progress the page resumes: the loose one, or the mock's own in mock mode. */
export function sectionInProgress(
  attempts: AttemptRepository,
  activity: AttemptActivity,
  mockExamId: string | undefined,
): Promise<Attempt | undefined> {
  return mockExamId !== undefined
    ? attempts.getInProgressForMock(mockExamId, activity)
    : attempts.getInProgress(activity);
}

/** Tags a new section attempt as a step of the mock exam (unchanged outside mock mode). */
export function forMock(attempt: Attempt, mock: MockSectionMode | undefined): Attempt {
  return mock ? { ...attempt, mockExamId: mock.mockExamId } : attempt;
}
