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
});
