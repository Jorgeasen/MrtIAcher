import { describe, expect, it } from 'vitest';
import { estimatedResult } from './estimate';
import { latestMediation } from './marks';
import { attempt, CTX, gradedTask, pendingTask } from '../../test/progressFixtures';

describe('estimatedResult', () => {
  it('uses the newest fully marked section even if a newer one is pending', () => {
    const attempts = [
      attempt({
        id: 'w1',
        activity: 'writing',
        finishedAt: 10,
        tasks: [gradedTask('w1', 8), gradedTask('w2', 8)],
      }),
      attempt({
        id: 'w2',
        activity: 'writing',
        finishedAt: 20,
        tasks: [pendingTask('w1'), pendingTask('w2')],
      }),
    ];
    const { result, newerPending } = estimatedResult(attempts, 'B1', CTX);
    expect(result.activities.writing.mark).toBe(8);
    expect(newerPending).toEqual({ writing: true });
  });

  it('does not flag a pending attempt that is older than the marked one', () => {
    const attempts = [
      attempt({ id: 'w1', activity: 'writing', finishedAt: 10, tasks: [pendingTask('w1')] }),
      attempt({
        id: 'w2',
        activity: 'writing',
        finishedAt: 20,
        tasks: [gradedTask('w1', 8), gradedTask('w2', 8)],
      }),
    ];
    expect(estimatedResult(attempts, 'B1', CTX).newerPending).toEqual({});
  });

  it('ignores attempts of another level and practice attempts', () => {
    const attempts = [
      attempt({ id: 'r1', activity: 'reading', level: 'B2', sectionMark: 9 }),
      attempt({ id: 'r2', activity: 'reading', mode: 'task', sectionMark: 9 }),
    ];
    expect(estimatedResult(attempts, 'B1', CTX).result.activities.reading.mark).toBe('pending');
  });

  it('is pending for an activity without sections, and mediation matches latestMediation', () => {
    const attempts = [
      attempt({ id: 'r', activity: 'reading', sectionMark: 7 }),
      attempt({ id: 'w', activity: 'writing', tasks: [gradedTask('w1', 8), gradedTask('w2', 8)] }),
      attempt({
        id: 's',
        activity: 'speaking',
        tasks: [gradedTask('s1', 8), gradedTask('s2', 8), gradedTask('sm', 7)],
      }),
    ];
    const { result } = estimatedResult(attempts, 'B1', CTX);
    expect(result.activities.listening.mark).toBe('pending');
    expect(result.activities.mediation.mark).toBe(latestMediation(attempts, CTX).mark);
    expect(result.activities.mediation.mark).toBe(7.5);
    expect(result.outcome).toBe('pending');
  });

  it('with no marked section the activity is just pending, without a newer warning', () => {
    const attempts = [
      attempt({ id: 'w1', activity: 'writing', finishedAt: 10, tasks: [pendingTask('w1')] }),
    ];
    const { result, newerPending } = estimatedResult(attempts, 'B1', CTX);
    expect(result.activities.writing.mark).toBe('pending');
    expect(newerPending).toEqual({});
  });

  it('tells untried activities apart from pending ones', () => {
    const attempts = [
      attempt({ id: 'r', activity: 'reading', sectionMark: 7 }),
      // writing waits for its marks, its coproduction too: mediation is pending, not untried
      attempt({ id: 'w', activity: 'writing', tasks: [pendingTask('w1'), pendingTask('w2')] }),
      // a practice reading or another level does not make listening tried
      attempt({ id: 'l', activity: 'listening', mode: 'task', sectionMark: 9 }),
      attempt({ id: 'l2', activity: 'listening', level: 'B2', sectionMark: 9 }),
    ];
    const { result, untried } = estimatedResult(attempts, 'B1', CTX);
    expect(result.activities.reading.mark).toBe(7);
    expect(result.activities.writing.mark).toBe('pending');
    expect(result.activities.listening.mark).toBe('pending');
    expect(untried).toEqual({ listening: true, speaking: true });
    // the outcome is the same as before: nothing failed, something is not marked yet
    expect(result.outcome).toBe('pending');
  });

  it('with no attempts every activity is untried', () => {
    expect(estimatedResult([], 'B1', CTX).untried).toEqual({
      reading: true,
      listening: true,
      writing: true,
      speaking: true,
      mediation: true,
    });
  });

  it('mediation is tried once any completed attempt of the level has a mediation task', () => {
    const practice = attempt({
      id: 's',
      activity: 'speaking',
      mode: 'task',
      tasks: [gradedTask('sm', 8)],
    });
    expect(estimatedResult([practice], 'B1', CTX).untried.mediation).toBeUndefined();
    expect(estimatedResult([practice], 'B1', CTX).result.activities.mediation.mark).toBe('pending');
    const monologue = attempt({ id: 's1', activity: 'speaking', tasks: [gradedTask('s1', 8)] });
    expect(estimatedResult([monologue], 'B1', CTX).untried.mediation).toBe(true);
    const abandoned = { ...practice, status: 'abandoned' as const };
    expect(estimatedResult([abandoned], 'B1', CTX).untried.mediation).toBe(true);
  });
});
