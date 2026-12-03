import { describe, expect, it } from 'vitest';
import type { MockExam } from '../../data/mockExams';
import { mockResult } from './mockResult';
import { attempt, CTX, gradedTask, pendingTask } from '../../test/progressFixtures';

function mock(steps: MockExam['steps']): MockExam {
  return { id: 'm', level: 'B1', startedAt: 1, status: 'completed', steps, current: 3 };
}

const STEPS: MockExam['steps'] = [
  { activity: 'reading', attemptId: 'r' },
  { activity: 'listening', attemptId: 'l' },
  { activity: 'writing', attemptId: 'w' },
  { activity: 'speaking', attemptId: 's' },
];

const reading = attempt({ id: 'r', activity: 'reading', sectionMark: 7, mockExamId: 'm' });
const listening = attempt({ id: 'l', activity: 'listening', sectionMark: 7, mockExamId: 'm' });
const writing = attempt({
  id: 'w',
  activity: 'writing',
  mockExamId: 'm',
  tasks: [gradedTask('w1', 8), gradedTask('w2', 8)],
});
const speaking = attempt({
  id: 's',
  activity: 'speaking',
  mockExamId: 'm',
  tasks: [gradedTask('s1', 8), gradedTask('s2', 8), gradedTask('sm', 8)],
});

describe('mockResult', () => {
  it('computes the five marks and the outcome', () => {
    const result = mockResult(mock(STEPS), [reading, listening, writing, speaking], CTX);
    expect(result.activities.writing.mark).toBe(8);
    expect(result.activities.speaking.mark).toBe(8);
    expect(result.activities.mediation.mark).toBe(8);
    expect(result.outcome).toBe('apto');
    expect(result.mean).toBe(7.6);
  });

  it('is pending while writing is not marked', () => {
    const pendingWriting = { ...writing, tasks: [gradedTask('w1', 8), pendingTask('w2')] };
    const result = mockResult(mock(STEPS), [reading, listening, pendingWriting, speaking], CTX);
    expect(result.activities.writing.mark).toBe('pending');
    expect(result.activities.mediation.mark).toBe('pending');
    expect(result.outcome).toBe('pending');
  });

  it('counts an absent step as absent and the exam as not passed', () => {
    const steps = STEPS.map((s) =>
      s.activity === 'listening' ? { activity: s.activity, absent: true } : s,
    );
    const result = mockResult(mock(steps), [reading, writing, speaking], CTX);
    expect(result.activities.listening.mark).toBe('absent');
    expect(result.outcome).toBe('no-apto');
  });

  it('an absent speaking step makes mediation absent too', () => {
    const steps = STEPS.map((s) =>
      s.activity === 'speaking' ? { activity: s.activity, absent: true } : s,
    );
    const result = mockResult(mock(steps), [reading, listening, writing], CTX);
    expect(result.activities.speaking.mark).toBe('absent');
    expect(result.activities.mediation.mark).toBe('absent');
  });

  it('a step without attempt is pending', () => {
    const steps = [{ activity: 'reading' as const }, ...STEPS.slice(1)];
    const result = mockResult(mock(steps), [listening, writing, speaking], CTX);
    expect(result.activities.reading.mark).toBe('pending');
  });

  it('is no-apto when a section mark is below 5, with nobody absent', () => {
    const weak = { ...listening, sectionMark: 4.9 };
    const result = mockResult(mock(STEPS), [reading, weak, writing, speaking], CTX);
    expect(result.activities.listening.outcome).toBe('failed');
    expect(result.outcome).toBe('no-apto');
  });

  it('ignores the mediation of an attempt that is not completed', () => {
    const abandoned = { ...speaking, status: 'abandoned' as const };
    const result = mockResult(mock(STEPS), [reading, listening, writing, abandoned], CTX);
    expect(result.activities.mediation.mark).toBe('pending');
  });
});
