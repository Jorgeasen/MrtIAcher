import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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

describe('startOfLocalDay across DST changes (Europe/Madrid)', () => {
  const HOUR = 60 * 60 * 1000;

  // Node re-reads TZ when process.env.TZ changes; stubEnv restores it afterwards.
  beforeAll(() => {
    vi.stubEnv('TZ', 'Europe/Madrid');
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('2026-03-29 (clocks forward) is a 23-hour day starting at local midnight', () => {
    const start = startOfLocalDay(Date.UTC(2026, 2, 29, 12));
    expect(start).toBe(Date.UTC(2026, 2, 28, 23)); // 00:00 CET = 23:00 UTC
    expect(startOfLocalDay(Date.UTC(2026, 2, 29, 21, 59))).toBe(start); // 23:59 CEST
    expect(startOfLocalDay(start + 23 * HOUR)).toBe(start + 23 * HOUR);
    expect(startOfLocalDay(start + 23 * HOUR - 1)).toBe(start);
  });

  it('2026-10-25 (clocks back) is a 25-hour day starting at local midnight', () => {
    const start = startOfLocalDay(Date.UTC(2026, 9, 25, 12));
    expect(start).toBe(Date.UTC(2026, 9, 24, 22)); // 00:00 CEST = 22:00 UTC
    expect(startOfLocalDay(Date.UTC(2026, 9, 25, 22, 59))).toBe(start); // 23:59 CET
    expect(startOfLocalDay(start + 25 * HOUR)).toBe(start + 25 * HOUR);
    expect(startOfLocalDay(start + 25 * HOUR - 1)).toBe(start);
  });
});
