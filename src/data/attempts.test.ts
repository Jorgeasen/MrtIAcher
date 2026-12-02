import { describe, expect, it } from 'vitest';
import { sanitizeAttempt } from './attempts';
import { makeAttempt } from './attemptRepository.contract';

describe('sanitizeAttempt', () => {
  it('accepts a valid attempt', () => {
    const attempt = makeAttempt({ id: 'a' });
    expect(sanitizeAttempt(attempt)).toEqual(attempt);
  });

  it('rejects corrupt rows', () => {
    const base = makeAttempt({ id: 'a' });
    expect(sanitizeAttempt(null)).toBeUndefined();
    expect(sanitizeAttempt('x')).toBeUndefined();
    expect(sanitizeAttempt({ id: 'a' })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, status: 'weird' })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, level: 'C1' })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, tasks: 'no' })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, startedAt: 'now' })).toBeUndefined();
  });

  it('accepts a writing attempt with text, medium and grading', () => {
    const attempt = makeAttempt({
      id: 'w',
      activity: 'writing',
      tasks: [
        {
          taskId: 'b1-writing-email-0001',
          answers: {},
          plays: 0,
          text: 'Hi Sam',
          medium: 'typed',
          grading: {
            status: 'graded',
            marks: { 'task-fulfilment': 7, accuracy: 6.5 },
            feedback: 'Good',
            source: 'parsed',
            gradedAt: 5,
          },
        },
      ],
    });
    expect(sanitizeAttempt(attempt)).toEqual(attempt);
  });

  it('rejects invalid writing fields', () => {
    const withTask = (extra: Record<string, unknown>) =>
      ({
        ...makeAttempt({ id: 'w', activity: 'writing' }),
        tasks: [{ taskId: 't', answers: {}, plays: 0, ...extra }],
      }) as unknown;
    const graded = (grading: Record<string, unknown>) => withTask({ grading });
    expect(sanitizeAttempt(withTask({ medium: 'pen' }))).toBeUndefined();
    expect(sanitizeAttempt(withTask({ text: 5 }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ status: 'done', marks: {} }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ status: 'graded', marks: { accuracy: 6 } }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ status: 'graded', marks: { Corrección: 5 } }))).toBeUndefined();
    expect(
      sanitizeAttempt(graded({ status: 'graded', marks: {}, feedback: 'x'.repeat(20_001) })),
    ).toBeUndefined();
    expect(
      sanitizeAttempt(graded({ status: 'graded', marks: {}, feedback: 'x'.repeat(20_000) })),
    ).toBeDefined();
  });

  it('reads an M3-shaped reading attempt back identical', () => {
    const m3 = {
      id: 'r',
      mode: 'section',
      level: 'B2',
      activity: 'reading',
      status: 'completed',
      startedAt: 1,
      finishedAt: 2,
      sectionMark: 6.5,
      tasks: [{ taskId: 'b2-reading-matching-0001', answers: { q1: 'A' }, plays: 0 }],
    };
    expect(sanitizeAttempt(m3)).toEqual(m3);
  });
});
