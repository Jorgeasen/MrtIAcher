import { describe, expect, it } from 'vitest';
import { markHistory } from './history';
import { attempt, CTX, gradedTask, pendingTask } from '../../test/progressFixtures';

describe('markHistory', () => {
  it('orders each series by date and skips unmarked, practice and other-level attempts', () => {
    const attempts = [
      attempt({ id: 'r2', activity: 'reading', finishedAt: 30, sectionMark: 8 }),
      attempt({ id: 'r1', activity: 'reading', finishedAt: 10, sectionMark: 6 }),
      attempt({ id: 'r3', activity: 'reading', finishedAt: 20, mode: 'task', sectionMark: 1 }),
      attempt({ id: 'r4', activity: 'reading', finishedAt: 25, level: 'B2', sectionMark: 1 }),
      attempt({ id: 'w', activity: 'writing', finishedAt: 15, tasks: [pendingTask('w1')] }),
    ];
    const history = markHistory(attempts, 'B1', CTX);
    expect(history.reading).toEqual([
      { at: 10, mark: 6 },
      { at: 30, mark: 8 },
    ]);
    expect(history.writing).toEqual([]);
    expect(history.listening).toEqual([]);
  });

  it('adds a mediation point when the combined mark appears or changes', () => {
    const attempts = [
      attempt({ id: 'w', activity: 'writing', finishedAt: 10, tasks: [gradedTask('w2', 8)] }),
      attempt({
        id: 's',
        activity: 'speaking',
        finishedAt: 20,
        mode: 'task',
        tasks: [gradedTask('sm', 8)],
      }),
    ];
    expect(markHistory(attempts, 'B1', CTX).mediation).toEqual([{ at: 20, mark: 8 }]);
  });
});
