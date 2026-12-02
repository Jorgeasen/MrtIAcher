import { describe, expect, it } from 'vitest';
import type { Attempt } from '../../data/attempts';
import {
  abandonMock,
  canOpenStep,
  completeStep,
  countAsAbsent,
  mockPath,
  mockStepPath,
  newMockExam,
  startOral,
  stepState,
  withStepAttempt,
} from './mockHelpers';

const T0 = new Date('2026-12-03T10:00:00Z').getTime();

function attempt(over: Partial<Attempt>): Attempt {
  return {
    id: 'a1',
    mode: 'section',
    level: 'B1',
    activity: 'reading',
    status: 'completed',
    startedAt: T0,
    tasks: [],
    mockExamId: 'm1',
    ...over,
  };
}

describe('mockHelpers', () => {
  it('builds the paths', () => {
    expect(mockPath('m1')).toBe('/mock/m1');
    expect(mockStepPath('m1', 2)).toBe('/mock/m1/step/2');
  });

  it('starts a written mock with the four steps at step 0', () => {
    const mock = newMockExam('B2', T0, 'm1');
    expect(mock).toEqual({
      id: 'm1',
      level: 'B2',
      startedAt: T0,
      status: 'written',
      steps: [
        { activity: 'reading' },
        { activity: 'listening' },
        { activity: 'writing' },
        { activity: 'speaking' },
      ],
      current: 0,
    });
  });

  it('records the attempt of a step and advances when it is completed', () => {
    const mock = newMockExam('B1', T0, 'm1');
    const started = withStepAttempt(mock, 0, 'a1');
    expect(started.steps[0]).toEqual({ activity: 'reading', attemptId: 'a1' });
    const done = completeStep(started, attempt({ id: 'a2' }), T0);
    expect(done.steps[0]).toEqual({ activity: 'reading', attemptId: 'a2' });
    expect(done.current).toBe(1);
    expect(done.status).toBe('written');
  });

  it('ignores an attempt of another mock or another activity', () => {
    const mock = newMockExam('B1', T0, 'm1');
    expect(completeStep(mock, attempt({ mockExamId: 'other' }), T0)).toBe(mock);
    expect(completeStep(mock, attempt({ activity: 'listening' }), T0)).toBe(mock);
    expect(completeStep(mock, attempt({ status: 'in-progress' }), T0)).toBe(mock);
  });

  it('moves to oral-pending after writing and to completed after speaking', () => {
    let mock = { ...newMockExam('B1', T0, 'm1'), current: 2 };
    mock = completeStep(mock, attempt({ activity: 'writing' }), T0);
    expect(mock.status).toBe('oral-pending');
    expect(mock.current).toBe(3);
    expect(canOpenStep(mock, 3)).toBe(false);
    mock = startOral(mock);
    expect(mock.status).toBe('oral');
    expect(canOpenStep(mock, 3)).toBe(true);
    mock = completeStep(mock, attempt({ activity: 'speaking' }), T0 + 5);
    expect(mock.status).toBe('completed');
    expect(mock.current).toBe(3);
    expect(mock.finishedAt).toBe(T0 + 5);
  });

  it('counts a step as not taken and advances', () => {
    const mock = withStepAttempt(newMockExam('B1', T0, 'm1'), 0, 'a1');
    const next = countAsAbsent(mock, T0);
    expect(next.steps[0]).toEqual({ activity: 'reading', attemptId: 'a1', absent: true });
    expect(next.current).toBe(1);
  });

  it('only opens the current step of the right part', () => {
    const mock = newMockExam('B1', T0, 'm1');
    expect(canOpenStep(mock, 0)).toBe(true);
    expect(canOpenStep(mock, 1)).toBe(false);
    expect(canOpenStep(abandonMock(mock), 0)).toBe(false);
    expect(startOral(mock)).toBe(mock);
  });

  it('tells the state of the current step from its attempt', () => {
    expect(stepState(undefined)).toBe('not-started');
    expect(stepState(attempt({ status: 'in-progress' }))).toBe('in-progress');
    expect(stepState(attempt({ status: 'abandoned' }))).toBe('interrupted');
    expect(stepState(attempt({ status: 'completed' }))).toBe('done');
  });
});
