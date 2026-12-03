import { describe, expect, it } from 'vitest';
import { latestMediation, sectionMark } from './marks';
import { attempt, CTX, gradedTask, pendingTask } from '../../test/progressFixtures';

describe('sectionMark', () => {
  it('reading and listening use the stored section mark', () => {
    expect(sectionMark(attempt({ id: 'r', activity: 'reading', sectionMark: 7.3 }), CTX)).toBe(7.3);
    expect(sectionMark(attempt({ id: 'l', activity: 'listening', sectionMark: 4 }), CTX)).toBe(4);
  });

  it('writing: both tasks graded give the scale mark of the sum over 80', () => {
    // 4 criteria x 8 = 32 per task, 64 / 80 = 8
    const a = attempt({
      id: 'w',
      activity: 'writing',
      tasks: [gradedTask('w1', 8), gradedTask('w2', 8)],
    });
    expect(sectionMark(a, CTX)).toBe(8);
  });

  it('writing: a pending task makes it pending', () => {
    const a = attempt({
      id: 'w',
      activity: 'writing',
      tasks: [gradedTask('w1', 8), pendingTask('w2')],
    });
    expect(sectionMark(a, CTX)).toBe('pending');
  });

  it('speaking: monologue and dialogue counted twice; the mediation task is ignored', () => {
    // 5 criteria x 8 = 40 each, (40 + 40) x 2 = 160 / 200 = 8
    const a = attempt({
      id: 's',
      activity: 'speaking',
      tasks: [gradedTask('s1', 8), gradedTask('s2', 8), pendingTask('sm')],
    });
    expect(sectionMark(a, CTX)).toBe(8);
  });

  it('speaking: a pending part is pending', () => {
    const a = attempt({
      id: 's',
      activity: 'speaking',
      tasks: [gradedTask('s1', 8), pendingTask('s2')],
    });
    expect(sectionMark(a, CTX)).toBe('pending');
  });

  it('is undefined for practice and for attempts that did not finish', () => {
    const practice = attempt({ id: 'p', activity: 'reading', mode: 'task', sectionMark: 7 });
    const abandoned = attempt({
      id: 'x',
      activity: 'reading',
      status: 'abandoned',
      sectionMark: 7,
    });
    expect(sectionMark(practice, CTX)).toBeUndefined();
    expect(sectionMark(abandoned, CTX)).toBeUndefined();
  });
});

describe('latestMediation', () => {
  it('takes the newest graded oral and written parts, whatever the order of the input', () => {
    const attempts = [
      attempt({ id: 'w-old', activity: 'writing', finishedAt: 10, tasks: [gradedTask('w2', 2.5)] }),
      attempt({ id: 'w-new', activity: 'writing', finishedAt: 30, tasks: [gradedTask('w2', 7)] }),
      attempt({
        id: 's-new',
        activity: 'speaking',
        mode: 'task',
        finishedAt: 20,
        tasks: [gradedTask('sm', 8)],
      }),
      attempt({ id: 's-pend', activity: 'speaking', finishedAt: 40, tasks: [pendingTask('sm')] }),
    ];
    // written 14, oral 16: 30 / 40 = 7.5
    expect(latestMediation(attempts, CTX)).toEqual({ oral: 16, written: 14, mark: 7.5 });
  });

  it('is pending while a part is missing', () => {
    const attempts = [attempt({ id: 'w', activity: 'writing', tasks: [gradedTask('w1', 8)] })];
    expect(latestMediation(attempts, CTX)).toEqual({ mark: 'pending' });
  });
});
