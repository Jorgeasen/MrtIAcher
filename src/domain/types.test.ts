import { describe, expect, it } from 'vitest';
import { isLevel } from './types';

describe('isLevel', () => {
  it('accepts B1 and B2 only', () => {
    expect(isLevel('B2')).toBe(true);
    expect(isLevel('C1')).toBe(false);
    expect(isLevel(undefined)).toBe(false);
  });
});
