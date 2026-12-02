import { describe, expect, it } from 'vitest';
import { checkTypedAnswer, startOfLocalDay } from './answer';

describe('checkTypedAnswer', () => {
  it('ignores case and extra spaces', () => {
    expect(checkTypedAnswer('Reliable ', ['reliable'])).toBe(true);
    expect(checkTypedAnswer('  look   after ', ['look after'])).toBe(true);
  });

  it('treats curly and straight apostrophes as equal', () => {
    expect(checkTypedAnswer('don’t', ["don't"])).toBe(true);
    expect(checkTypedAnswer("don't", ['don’t'])).toBe(true);
  });

  it('accepts any listed variant', () => {
    expect(checkTypedAnswer('colour', ['color', 'colour'])).toBe(true);
  });

  it('rejects misspellings and empty input', () => {
    expect(checkTypedAnswer('relyable', ['reliable'])).toBe(false);
    expect(checkTypedAnswer('   ', ['reliable'])).toBe(false);
    expect(checkTypedAnswer('reliable', [])).toBe(false);
  });
});

describe('startOfLocalDay', () => {
  it('returns local midnight of the same day', () => {
    const now = new Date(2026, 11, 2, 23, 59, 30).getTime();
    expect(startOfLocalDay(now)).toBe(new Date(2026, 11, 2, 0, 0, 0, 0).getTime());
  });

  it('is idempotent at midnight', () => {
    const midnight = new Date(2026, 11, 3).getTime();
    expect(startOfLocalDay(midnight)).toBe(midnight);
    expect(startOfLocalDay(midnight - 1)).toBe(new Date(2026, 11, 2).getTime());
  });
});
