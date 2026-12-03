import type { ContentCatalog } from '../../content/contentCatalog';
import { getExamSpec } from '../../content/examSpecs';
import type { Attempt } from '../../data/attempts';
import { isOpenMock, MOCK_STEPS, type MockExam } from '../../data/mockExams';
import { composeSection } from '../../domain/taskSelection';
import type { Level } from '../../domain/types';
import { composeSpeakingSection } from '../speaking/speakingHelpers';

export function mockPath(id: string): string {
  return `/mock/${id}`;
}

export function mockStepPath(id: string, index: number): string {
  return `/mock/${id}/step/${index}`;
}

/** True when the level has enough tasks to compose the four sections of a mock exam. */
export function canComposeMock(level: Level, content: Pick<ContentCatalog, 'listRefs'>): boolean {
  const spec = getExamSpec(level).activities;
  const written = (['reading', 'listening', 'writing'] as const).every(
    (activity) =>
      composeSection(
        spec[activity].tasks.map((s) => s.id),
        content.listRefs(level, activity),
        [],
        () => 0,
      ) !== null,
  );
  return written && composeSpeakingSection(level, content, [], () => 0) !== null;
}

/** A new mock exam: written part in progress, at its first step. */
export function newMockExam(level: Level, now: number, id: string = crypto.randomUUID()): MockExam {
  return {
    id,
    level,
    startedAt: now,
    status: 'written',
    steps: MOCK_STEPS.map((activity) => ({ activity })),
    current: 0,
  };
}

/** Points step `index` at the attempt that carries it (a repeated step replaces the old one). */
export function withStepAttempt(mock: MockExam, index: number, attemptId: string): MockExam {
  return {
    ...mock,
    steps: mock.steps.map((step, i) => (i === index ? { ...step, attemptId } : step)),
  };
}

/**
 * The current step is over (handed in or not taken): go to the next one. The written part ends
 * before speaking (`oral-pending`); the last step ends the mock exam.
 */
function advance(mock: MockExam, now: number): MockExam {
  const next = mock.current + 1;
  const nextStep = mock.steps[next];
  if (!nextStep) return { ...mock, status: 'completed', finishedAt: now };
  if (nextStep.activity === 'speaking' && mock.status === 'written') {
    return { ...mock, status: 'oral-pending', current: next };
  }
  return { ...mock, current: next };
}

/** The section of the current step was handed in. Anything else returns the mock unchanged. */
export function completeStep(mock: MockExam, attempt: Attempt, now: number): MockExam {
  const step = mock.steps[mock.current];
  if (
    !isOpenMock(mock) ||
    !step ||
    attempt.mockExamId !== mock.id ||
    attempt.activity !== step.activity ||
    attempt.status !== 'completed'
  ) {
    return mock;
  }
  return advance(withStepAttempt(mock, mock.current, attempt.id), now);
}

/** "Count it as not taken": the step counts as absent and the mock exam goes on. */
export function countAsAbsent(mock: MockExam, now: number): MockExam {
  if (!isOpenMock(mock)) return mock;
  const marked = {
    ...mock,
    steps: mock.steps.map((step, i) => (i === mock.current ? { ...step, absent: true } : step)),
  };
  return advance(marked, now);
}

/** "Do the oral part now". */
export function startOral(mock: MockExam): MockExam {
  return mock.status === 'oral-pending' ? { ...mock, status: 'oral' } : mock;
}

export function abandonMock(mock: MockExam): MockExam {
  return isOpenMock(mock) ? { ...mock, status: 'abandoned' } : mock;
}

/** Whether step `index` can be opened now: the current one, in the part that is under way. */
export function canOpenStep(mock: MockExam, index: number): boolean {
  const step = mock.steps[index];
  if (!step || index !== mock.current) return false;
  if (step.activity === 'speaking') return mock.status === 'oral';
  return mock.status === 'written';
}

export type StepState = 'not-started' | 'in-progress' | 'interrupted' | 'done';

/** State of the current step from the attempt that carries it (if any). */
export function stepState(attempt: Attempt | undefined): StepState {
  if (!attempt) return 'not-started';
  if (attempt.status === 'in-progress') return 'in-progress';
  if (attempt.status === 'abandoned') return 'interrupted';
  return 'done';
}
