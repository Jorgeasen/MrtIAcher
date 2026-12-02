import { describe, expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import { getExamSpec } from '../../content/examSpecs';
import type { Attempt } from '../../data/attempts';
import { FEEDBACK_MAX } from '../../domain/grading';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { applyGrading, gradingTasks, IncompleteMarksError } from './gradingHelpers';
import { resolveWritingTasks } from '../writing/writingHelpers';

const P_ID = 'b1-writing-written-production-0001';
const C_ID = 'b1-writing-written-coproduction-mediation-0001';

const T = 1_800_000_000_000;

function sectionAttempt(): Attempt {
  return {
    id: 'a1',
    mode: 'section',
    level: 'B1',
    activity: 'writing',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: [
      {
        taskId: 'p',
        answers: {},
        plays: 0,
        text: 'one',
        medium: 'typed',
        grading: { status: 'pending', marks: {} },
      },
      {
        taskId: 'c',
        answers: {},
        plays: 0,
        text: 'two',
        medium: 'typed',
        grading: { status: 'pending', marks: {} },
      },
    ],
  };
}

const MARKS = { 'task-fulfilment': 7, organisation: 6.5, range: 5, accuracy: 8 } as const;

describe('applyGrading', () => {
  it('grades one task with its marks, source, date and feedback', () => {
    const before = sectionAttempt();
    const after = applyGrading(before, 'p', { ...MARKS }, 'parsed', 'Good work', T);
    expect(after.tasks[0]?.grading).toEqual({
      status: 'graded',
      marks: MARKS,
      source: 'parsed',
      gradedAt: T,
      feedback: 'Good work',
    });
    expect(after.tasks[0]?.text).toBe('one');
    expect(after.tasks[1]).toBe(before.tasks[1]);
    expect(before.tasks[0]?.grading).toEqual({ status: 'pending', marks: {} });
  });

  it('cuts the feedback to FEEDBACK_MAX and leaves it out when there is none', () => {
    const long = applyGrading(sectionAttempt(), 'p', { ...MARKS }, 'parsed', 'x'.repeat(25_000), T);
    expect(long.tasks[0]?.grading?.feedback).toHaveLength(FEEDBACK_MAX);
    const manual = applyGrading(sectionAttempt(), 'c', { ...MARKS }, 'manual', undefined, T);
    expect(manual.tasks[1]?.grading).toEqual({
      status: 'graded',
      marks: MARKS,
      source: 'manual',
      gradedAt: T,
    });
    const blank = applyGrading(sectionAttempt(), 'c', { ...MARKS }, 'manual', '   ', T);
    expect(blank.tasks[1]?.grading).not.toHaveProperty('feedback');
  });

  it('overwrites an earlier grading when the task is graded again', () => {
    const first = applyGrading(sectionAttempt(), 'p', { ...MARKS }, 'parsed', 'First', T);
    const again = applyGrading(first, 'p', { ...MARKS, accuracy: 2.5 }, 'manual', undefined, T + 5);
    expect(again.tasks[0]?.grading).toEqual({
      status: 'graded',
      marks: { ...MARKS, accuracy: 2.5 },
      source: 'manual',
      gradedAt: T + 5,
    });
  });
});

describe('gradingTasks', () => {
  it('gives each task its criteria and maxima, with written mediation on the coproduction', () => {
    const catalog = createContentCatalog(writingFixtureFiles);
    const attempt: Attempt = {
      ...sectionAttempt(),
      tasks: [P_ID, C_ID].map((taskId) => ({ taskId, answers: {}, plays: 0 })),
    };
    const resolved = resolveWritingTasks(attempt, catalog);
    if (!resolved) throw new Error('fixtures missing');
    const own = ['task-fulfilment', 'organisation', 'range', 'accuracy'];
    expect(gradingTasks(getExamSpec('B1'), resolved)).toEqual([
      { taskId: P_ID, title: 'A new hobby', own, ownMax: 40, mediation: [], mediationMax: 0 },
      {
        taskId: C_ID,
        title: 'Getting to the city centre',
        own,
        ownMax: 40,
        mediation: ['mediation-task', 'mediation-strategies'],
        mediationMax: 20,
      },
    ]);
  });
});

describe('applyGrading with the required criteria', () => {
  const OWN = ['task-fulfilment', 'organisation', 'range', 'accuracy'] as const;

  it('grades when every required criterion has a band', () => {
    const after = applyGrading(sectionAttempt(), 'p', { ...MARKS }, 'manual', undefined, T, OWN);
    expect(after.tasks[0]?.grading?.status).toBe('graded');
  });

  it('refuses to mark a task graded when a required criterion is missing', () => {
    const three = { 'task-fulfilment': 7, organisation: 6.5, range: 5 } as const;
    expect(() => applyGrading(sectionAttempt(), 'p', three, 'manual', undefined, T, OWN)).toThrow(
      IncompleteMarksError,
    );
    expect(() =>
      applyGrading(sectionAttempt(), 'c', { ...MARKS }, 'parsed', undefined, T, [
        ...OWN,
        'mediation-task',
      ]),
    ).toThrow(/mediation-task/);
  });
});
