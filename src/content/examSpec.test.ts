import { describe, expect, it } from 'vitest';
import { examSpecSchema, gradedCriteria } from './examSpec';
import { getExamSpec } from './examSpecs';
import type { ExamSpec } from './examSpec';

function validSpec(): ExamSpec {
  return {
    level: 'B1',
    validFor: '2025-2026',
    sources: [
      {
        title: 'Orden de 11 de noviembre de 2020',
        url: 'https://juntadeandalucia.es/boja/2020/227/13',
      },
    ],
    rubricBands: [10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0],
    passRule: { scale: 10, decimals: 1, minPerActivity: 5, minMean: 6.5, keepThreshold: 6.5 },
    activities: {
      reading: {
        maxRawScore: 26,
        durationMinutes: 60,
        tasks: [
          { id: 'reading-1', type: 'matching', maxScore: 6, items: 6 },
          { id: 'reading-2', type: 'gapped-text', maxScore: 10, items: 10 },
          { id: 'reading-3', type: 'multiple-choice', maxScore: 10, items: 10, options: 3 },
        ],
      },
      listening: {
        maxRawScore: 26,
        durationMinutes: 45,
        tasks: [
          { id: 'listening-1', type: 'matching', maxScore: 6, items: 6, playCount: 2 },
          { id: 'listening-2', type: 'matching', maxScore: 10, items: 10, playCount: 2 },
          { id: 'listening-3', type: 'sentence-completion', maxScore: 10, items: 10, playCount: 2 },
        ],
      },
      writing: {
        maxRawScore: 80,
        durationMinutes: 60,
        tasks: [
          {
            id: 'writing-1',
            type: 'written-production',
            maxScore: 40,
            wordsMin: 125,
            wordsMax: 150,
          },
          {
            id: 'writing-2',
            type: 'written-coproduction-mediation',
            maxScore: 40,
            wordsMin: 100,
            wordsMax: 125,
          },
        ],
      },
      speaking: {
        maxRawScore: 200,
        durationMinutes: null,
        tasks: [
          { id: 'speaking-1', type: 'oral-monologue', maxScore: 100 },
          { id: 'speaking-2', type: 'oral-dialogue', maxScore: 100, mode: 'pair' },
        ],
      },
      mediation: {
        maxRawScore: 40,
        durationMinutes: null,
        tasks: [
          {
            id: 'mediation-written',
            type: 'written-coproduction-mediation',
            maxScore: 20,
            sharedWith: 'writing-2',
          },
          { id: 'mediation-oral', type: 'oral-mediation', maxScore: 20 },
        ],
      },
    },
  };
}

function messages(input: unknown): string[] {
  const result = examSpecSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')} ${i.message}`);
}

describe('examSpecSchema', () => {
  it('accepts a valid spec', () => {
    expect(examSpecSchema.safeParse(validSpec()).success).toBe(true);
  });

  it('rejects when task maxScores do not sum to maxRawScore', () => {
    const spec = validSpec();
    spec.activities.reading.maxRawScore = 30;
    const msgs = messages(spec);
    expect(msgs.length).toBeGreaterThan(0);
    expect(msgs.join('\n')).toContain('activities.reading');
  });

  it('rejects wordsMin greater than wordsMax', () => {
    const spec = validSpec();
    const task = spec.activities.writing.tasks[0]!;
    task.wordsMin = 200;
    task.wordsMax = 150;
    expect(messages(spec).join('\n')).toContain('activities.writing.tasks.0');
  });

  it('rejects a missing activity', () => {
    const { mediation: _mediation, ...rest } = validSpec().activities;
    void _mediation;
    expect(messages({ ...validSpec(), activities: rest }).length).toBeGreaterThan(0);
  });

  it('rejects an unknown activity key', () => {
    const spec = validSpec();
    const activities = { ...spec.activities, grammar: spec.activities.reading };
    expect(messages({ ...spec, activities }).length).toBeGreaterThan(0);
  });

  it('rejects duplicate task ids across the exam', () => {
    const spec = validSpec();
    spec.activities.listening.tasks[0]!.id = 'reading-1';
    expect(messages(spec).join('\n')).toContain('reading-1');
  });

  it('rejects sharedWith pointing to a non-existent task id', () => {
    const spec = validSpec();
    spec.activities.mediation.tasks[0]!.sharedWith = 'writing-9';
    expect(messages(spec).join('\n')).toContain('sharedWith');
  });

  it('rejects sharedWith equal to the task own id', () => {
    const spec = validSpec();
    const task = spec.activities.mediation.tasks[0]!;
    task.sharedWith = task.id;
    expect(messages(spec).join('\n')).toContain('own id');
  });

  it('rejects rubricBands that are not strictly descending within 0–10', () => {
    const notDescending = { ...validSpec(), rubricBands: [10, 9, 9, 7, 6.5, 5, 4, 2.5, 1, 0] };
    const outOfRange = { ...validSpec(), rubricBands: [11, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0] };
    expect(messages(notDescending).join('\n')).toContain('rubricBands');
    expect(messages(outOfRange).join('\n')).toContain('rubricBands');
  });

  it("rejects level 'C1'", () => {
    expect(messages({ ...validSpec(), level: 'C1' }).length).toBeGreaterThan(0);
  });
});

describe('examSpecSchema (milestone 3 fields)', () => {
  it('accepts options on a matching task', () => {
    const spec = validSpec();
    spec.activities.reading.tasks[0]!.options = 5;
    expect(examSpecSchema.safeParse(spec).success).toBe(true);
  });

  it('accepts the guided-listening timings and maxWords on reading', () => {
    const spec = validSpec();
    Object.assign(spec.activities.listening.tasks[0]!, {
      readingTimeSeconds: 120,
      reviewTimeSeconds: 60,
      pauseBetweenPlaysSeconds: 30,
      maxTaskMinutes: 15,
    });
    spec.activities.reading.maxWords = 1800;
    expect(examSpecSchema.safeParse(spec).success).toBe(true);
  });

  it('rejects non-positive timings and maxWords', () => {
    const spec = validSpec();
    spec.activities.listening.tasks[0]!.readingTimeSeconds = 0;
    expect(messages(spec).join('\n')).toContain('readingTimeSeconds');
    const other = validSpec();
    other.activities.reading.maxWords = -1;
    expect(messages(other).join('\n')).toContain('maxWords');
  });
});

describe('rubric criteria ids', () => {
  it('rejects a display name and accepts a criterion id', () => {
    const spec = validSpec();
    const asJson = JSON.parse(JSON.stringify(spec)) as {
      activities: { writing: { tasks: { rubric: unknown }[] } };
    };
    asJson.activities.writing.tasks[0]!.rubric = { criteria: ['Corrección'], markers: 1 };
    expect(messages(asJson).join(' ')).toContain('activities.writing.tasks.0.rubric.criteria');
    spec.activities.writing.tasks[0]!.rubric = { criteria: ['accuracy'], markers: 1 };
    expect(examSpecSchema.safeParse(spec).success).toBe(true);
  });
});

describe('gradedCriteria', () => {
  const b1 = getExamSpec('B1');
  const slot = (id: string) => b1.activities.writing.tasks.find((t) => t.id === id)!;

  it('adds the written mediation criteria to the task it is shared with', () => {
    expect(gradedCriteria(b1, slot('writing-2'))).toEqual({
      own: ['task-fulfilment', 'organisation', 'range', 'accuracy'],
      mediation: ['mediation-task', 'mediation-strategies'],
    });
  });

  it('has no mediation criteria for the production task', () => {
    expect(gradedCriteria(b1, slot('writing-1'))).toEqual({
      own: ['task-fulfilment', 'organisation', 'range', 'accuracy'],
      mediation: [],
    });
  });

  it('is empty for a task without rubric', () => {
    expect(gradedCriteria(b1, b1.activities.reading.tasks[0]!)).toEqual({ own: [], mediation: [] });
  });
});

describe('examSpecSchema (preparation time)', () => {
  it('accepts prepMinutes on a task and on an activity', () => {
    const spec = validSpec();
    spec.activities.speaking.prepMinutes = 20;
    spec.activities.speaking.tasks[0]!.prepMinutes = 8;
    expect(examSpecSchema.safeParse(spec).success).toBe(true);
  });

  it('rejects a non-positive prepMinutes', () => {
    const spec = validSpec();
    spec.activities.speaking.tasks[0]!.prepMinutes = 0;
    expect(messages(spec).join('\n')).toContain('prepMinutes');
    const other = validSpec();
    other.activities.speaking.prepMinutes = -1;
    expect(messages(other).join('\n')).toContain('prepMinutes');
  });
});
