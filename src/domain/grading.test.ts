import { describe, expect, it } from 'vitest';
import {
  ANCHOR_BANDS,
  BANDS,
  CRITERION_IDS,
  FEEDBACK_MAX,
  isBand,
  isCriterionId,
  pointsFor,
  sectionMarkFromPoints,
  type CriterionId,
} from './grading';
import { toScaleMark, type PassRule } from './scoring';

describe('bands', () => {
  it('lists the official scale, anchors included', () => {
    expect(BANDS).toEqual([10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0]);
    expect(ANCHOR_BANDS).toEqual([10, 8, 6.5, 5, 2.5, 0]);
    for (const anchor of ANCHOR_BANDS) expect(isBand(anchor)).toBe(true);
  });

  it('accepts only numbers of the scale', () => {
    expect(isBand(6.5)).toBe(true);
    expect(isBand(0)).toBe(true);
    expect(isBand(6)).toBe(false);
    expect(isBand('6.5')).toBe(false);
    expect(isBand(undefined)).toBe(false);
  });
});

describe('criterion ids', () => {
  it('has the eight stable ids', () => {
    expect(CRITERION_IDS).toHaveLength(8);
  });

  it('accepts ids and rejects display names', () => {
    expect(isCriterionId('accuracy')).toBe(true);
    expect(isCriterionId('mediation-strategies')).toBe(true);
    expect(isCriterionId('Corrección')).toBe(false);
    expect(isCriterionId(3)).toBe(false);
  });
});

const RULE: PassRule = {
  scale: 10,
  decimals: 1,
  minPerActivity: 5,
  minMean: 6.5,
  keepThreshold: 6.5,
};
const WRITING4: readonly CriterionId[] = ['task-fulfilment', 'organisation', 'range', 'accuracy'];

describe('external grading marks', () => {
  it('sums the criteria when all are present', () => {
    expect(FEEDBACK_MAX).toBe(20_000);
    const grading = {
      status: 'graded' as const,
      marks: { 'task-fulfilment': 7, organisation: 6.5, range: 5, accuracy: 6.5 } as const,
    };
    expect(pointsFor(grading, WRITING4)).toBe(25);
  });

  it('is undefined when a criterion is missing or there is no grading', () => {
    expect(pointsFor({ status: 'pending', marks: { organisation: 5 } }, WRITING4)).toBeUndefined();
    expect(pointsFor(undefined, WRITING4)).toBeUndefined();
  });

  it('scales the section mark or stays pending', () => {
    expect(sectionMarkFromPoints([25, 30], 80, RULE)).toBe(toScaleMark(55, 80, RULE));
    expect(sectionMarkFromPoints([25, undefined], 80, RULE)).toBe('pending');
  });
});
