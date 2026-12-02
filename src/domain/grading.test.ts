import { describe, expect, it } from 'vitest';
import { ANCHOR_BANDS, BANDS, CRITERION_IDS, isBand, isCriterionId } from './grading';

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
