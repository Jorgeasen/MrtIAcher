import { describe, expect, it } from 'vitest';
import { normalizeTopic } from './topic';

describe('normalizeTopic', () => {
  it('ignores case, outer spaces and hyphens', () => {
    expect(normalizeTopic('free-time')).toBe('free time');
    expect(normalizeTopic('  Free time ')).toBe('free time');
    expect(normalizeTopic('Free-Time')).toBe(normalizeTopic('free time'));
  });
});
