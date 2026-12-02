import { describe, expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import type { CriterionId } from '../../domain/grading';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { IncompleteMarksError } from '../grading/gradingHelpers';
import {
  applySelfAssessment,
  applySpeakingMarks,
  latestOralMediation,
  latestWrittenMediation,
  selfAssessedCriteria,
  speakingCriteria,
} from './speakingGrading';

const catalog = createContentCatalog({ ...speakingFixtureFiles, ...writingFixtureFiles });
const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
const MEDIATION = 'b1-mediation-oral-mediation-0001';
const COPRODUCTION = 'b1-writing-written-coproduction-mediation-0001';
const PRODUCTION = 'b1-writing-written-production-0001';
const MONO_CRITERIA: CriterionId[] = [
  'task-fulfilment',
  'organisation',
  'phonological-control',
  'range',
  'accuracy',
];
const OTHERS = { 'task-fulfilment': 8, organisation: 7, range: 6.5, accuracy: 5 } as const;

function attempt(
  taskIds: string[],
  grading?: Attempt['tasks'][number]['grading'],
  extra: Partial<Attempt> = {},
): Attempt {
  return {
    id: 'a1',
    mode: 'task',
    level: 'B1',
    activity: 'speaking',
    status: 'completed',
    startedAt: 1,
    finishedAt: 2,
    tasks: taskIds.map((taskId) => ({
      taskId,
      answers: {},
      plays: 0,
      grading: grading ?? { status: 'pending', marks: {} },
    })),
    ...extra,
  };
}

describe('speakingCriteria', () => {
  it('reads the criteria of the slot; only monologue and dialogue are self-assessed', () => {
    const mono = catalog.getSpeaking(MONOLOGUE);
    const med = catalog.getSpeaking(MEDIATION);
    if (!mono || !med) throw new Error('fixtures');
    expect(speakingCriteria('B1', mono)).toEqual(MONO_CRITERIA);
    expect(speakingCriteria('B1', med)).toEqual(['mediation-task', 'mediation-strategies']);
    expect(selfAssessedCriteria(MONO_CRITERIA)).toEqual(['phonological-control']);
    expect(selfAssessedCriteria(['mediation-task', 'mediation-strategies'])).toEqual([]);
  });
});

describe('applySpeakingMarks', () => {
  it("keeps Claude's phonological estimate apart and leaves the task pending", () => {
    const next = applySpeakingMarks(attempt([MONOLOGUE]), MONOLOGUE, {
      marks: OTHERS,
      suggested: { 'phonological-control': 6.5 },
      source: 'parsed',
      feedback: ' Nice. ',
      now: 10,
      criteria: MONO_CRITERIA,
    });
    expect(next.tasks[0]?.grading).toEqual({
      status: 'pending',
      marks: OTHERS,
      suggested: { 'phonological-control': 6.5 },
      source: 'parsed',
      feedback: 'Nice.',
      gradedAt: 10,
    });
  });

  it('never stores a phonological band from the marks themselves', () => {
    const next = applySpeakingMarks(attempt([MONOLOGUE]), MONOLOGUE, {
      marks: { ...OTHERS, 'phonological-control': 10 },
      source: 'manual',
      feedback: undefined,
      now: 10,
      criteria: MONO_CRITERIA,
    });
    expect(next.tasks[0]?.grading?.marks['phonological-control']).toBeUndefined();
    expect(next.tasks[0]?.grading?.status).toBe('pending');
  });

  it('completes the grading when the learner already assessed themselves', () => {
    const assessed = attempt([MONOLOGUE], {
      status: 'pending',
      marks: { 'phonological-control': 8 },
      selfAssessed: ['phonological-control'],
      suggested: { 'phonological-control': 6.5 },
    });
    const next = applySpeakingMarks(assessed, MONOLOGUE, {
      marks: OTHERS,
      source: 'parsed',
      feedback: 'Good',
      now: 11,
      criteria: MONO_CRITERIA,
    });
    expect(next.tasks[0]?.grading).toEqual({
      status: 'graded',
      marks: { ...OTHERS, 'phonological-control': 8 },
      selfAssessed: ['phonological-control'],
      suggested: { 'phonological-control': 6.5 },
      source: 'parsed',
      feedback: 'Good',
      gradedAt: 11,
    });
  });

  it('grades the oral mediation at once (no self-assessment)', () => {
    const next = applySpeakingMarks(attempt([MEDIATION]), MEDIATION, {
      marks: { 'mediation-task': 8, 'mediation-strategies': 7 },
      source: 'parsed',
      feedback: undefined,
      now: 12,
      criteria: ['mediation-task', 'mediation-strategies'],
    });
    expect(next.tasks[0]?.grading?.status).toBe('graded');
  });

  it('refuses marks with another criterion missing', () => {
    expect(() =>
      applySpeakingMarks(attempt([MONOLOGUE]), MONOLOGUE, {
        marks: { 'task-fulfilment': 8 },
        source: 'manual',
        feedback: undefined,
        now: 12,
        criteria: MONO_CRITERIA,
      }),
    ).toThrow(IncompleteMarksError);
  });
});

describe('applySelfAssessment', () => {
  it('puts the chosen band in the marks, flags it and grades the task', () => {
    const pasted = applySpeakingMarks(attempt([MONOLOGUE]), MONOLOGUE, {
      marks: OTHERS,
      suggested: { 'phonological-control': 6.5 },
      source: 'parsed',
      feedback: 'Fine',
      now: 10,
      criteria: MONO_CRITERIA,
    });
    const next = applySelfAssessment(pasted, MONOLOGUE, 7, 20, MONO_CRITERIA);
    expect(next.tasks[0]?.grading).toEqual({
      status: 'graded',
      marks: { ...OTHERS, 'phonological-control': 7 },
      selfAssessed: ['phonological-control'],
      suggested: { 'phonological-control': 6.5 },
      source: 'parsed',
      feedback: 'Fine',
      gradedAt: 20,
    });
  });

  it("works before Claude's marks arrive: the task stays pending", () => {
    const next = applySelfAssessment(attempt([MONOLOGUE]), MONOLOGUE, 8, 20, MONO_CRITERIA);
    expect(next.tasks[0]?.grading).toEqual({
      status: 'pending',
      marks: { 'phonological-control': 8 },
      selfAssessed: ['phonological-control'],
      gradedAt: 20,
    });
  });
});

describe('latest mediation marks', () => {
  const graded = (marks: Record<string, number>) => ({ status: 'graded' as const, marks });

  it('finds the newest graded written mediation /20', () => {
    const writing = (id: string, taskIds: string[], marks: Record<string, number>): Attempt => ({
      ...attempt(taskIds, graded(marks)),
      id,
      activity: 'writing',
    });
    const all = { 'task-fulfilment': 5, organisation: 5, range: 5, accuracy: 5 };
    expect(
      latestWrittenMediation(
        [
          writing('w0', [PRODUCTION], all),
          writing('w1', [COPRODUCTION], {
            ...all,
            'mediation-task': 8,
            'mediation-strategies': 6.5,
          }),
          writing('w2', [COPRODUCTION], { ...all, 'mediation-task': 1, 'mediation-strategies': 1 }),
        ],
        catalog,
      ),
    ).toBe(14.5);
    expect(latestWrittenMediation([writing('w3', [COPRODUCTION], all)], catalog)).toBeUndefined();
  });

  it('finds the newest graded oral mediation /20', () => {
    expect(
      latestOralMediation(
        [
          attempt([MEDIATION], { status: 'pending', marks: {} }),
          attempt([MEDIATION], graded({ 'mediation-task': 9, 'mediation-strategies': 8 })),
        ],
        catalog,
      ),
    ).toBe(17);
    expect(latestOralMediation([attempt([MONOLOGUE])], catalog)).toBeUndefined();
  });
});
