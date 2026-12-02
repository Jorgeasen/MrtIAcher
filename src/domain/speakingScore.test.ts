import { describe, expect, it } from 'vitest';
import { toScaleMark, type PassRule } from './scoring';
import {
  mediationActivityMark,
  SPEAKING_MARKERS,
  SPEAKING_SECTION_MAX,
  speakingSectionMark,
} from './speakingScore';

const RULE: PassRule = {
  scale: 10,
  decimals: 1,
  minPerActivity: 5,
  minMean: 6.5,
  keepThreshold: 6.5,
};

describe('speakingSectionMark', () => {
  it('counts each part twice over 200', () => {
    expect(SPEAKING_MARKERS).toBe(2);
    expect(speakingSectionMark([40, 30], RULE)).toBe(toScaleMark(140, 200, RULE));
    expect(speakingSectionMark([50, 50], RULE)).toBe(10);
  });

  it('is pending when a part is missing', () => {
    expect(speakingSectionMark([40, undefined], RULE)).toBe('pending');
  });

  it('is over a fixed 200 and needs exactly two parts', () => {
    expect(SPEAKING_SECTION_MAX).toBe(200);
    expect(speakingSectionMark([], RULE)).toBe('pending');
    expect(speakingSectionMark([40], RULE)).toBe('pending');
    expect(speakingSectionMark([40, 30, 10], RULE)).toBe('pending');
  });
});

describe('mediationActivityMark', () => {
  it('adds oral and written over 40', () => {
    expect(mediationActivityMark(14, 16, RULE)).toBe(toScaleMark(30, 40, RULE));
  });

  it('is pending when a part is missing', () => {
    expect(mediationActivityMark(undefined, 16, RULE)).toBe('pending');
    expect(mediationActivityMark(14, undefined, RULE)).toBe('pending');
  });
});
