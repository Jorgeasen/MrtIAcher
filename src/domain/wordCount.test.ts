import { describe, expect, it } from 'vitest';
import { countWords } from './wordCount';

describe('countWords', () => {
  it('counts whitespace-separated fragments with a letter or digit', () => {
    expect(countWords('')).toBe(0);
    expect(countWords("  Hi   Sam,\n how's it going? ")).toBe(5);
    expect(countWords('well-known')).toBe(1);
    expect(countWords("I'm 25 - ok")).toBe(3);
    expect(countWords('café')).toBe(1);
  });
});
