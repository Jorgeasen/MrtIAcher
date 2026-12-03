import { afterEach, describe, expect, it, vi } from 'vitest';
import { daysUntil, greetingKey } from './calendar';

afterEach(() => vi.unstubAllEnvs());

describe('greetingKey', () => {
  it.each([
    [0, 'evening'],
    [5, 'evening'],
    [6, 'morning'],
    [13, 'morning'],
    [14, 'afternoon'],
    [20, 'afternoon'],
    [21, 'evening'],
    [23, 'evening'],
  ] as const)('at %i h says %s', (hour, key) => {
    expect(greetingKey(hour)).toBe(key);
  });
});

describe('daysUntil', () => {
  it('tomorrow at 23:30 is 1 day away', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    expect(daysUntil('2026-12-04', new Date(2026, 11, 3, 23, 30))).toBe(1);
  });

  it('just after midnight, tomorrow is still 1 day away', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    expect(daysUntil('2026-12-04', new Date(2026, 11, 3, 0, 5))).toBe(1);
  });

  it('today is 0, at any hour', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    expect(daysUntil('2026-12-03', new Date(2026, 11, 3, 0, 0))).toBe(0);
    expect(daysUntil('2026-12-03', new Date(2026, 11, 3, 23, 59))).toBe(0);
  });

  it('a past date is null', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    expect(daysUntil('2026-12-02', new Date(2026, 11, 3, 0, 5))).toBeNull();
  });

  it('counts calendar days across the March clock change', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    // Spain moves to summer time on 29 March 2026: that day has 23 hours.
    expect(daysUntil('2026-03-30', new Date(2026, 2, 28, 23, 30))).toBe(2);
    expect(daysUntil('2026-04-15', new Date(2026, 2, 1, 0, 30))).toBe(45);
  });

  it('counts calendar days across the October clock change', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    expect(daysUntil('2026-10-26', new Date(2026, 9, 24, 23, 30))).toBe(2);
  });

  it('uses the local day, not UTC', () => {
    vi.stubEnv('TZ', 'Pacific/Auckland');
    // 08:00 local on 4 Dec is still 3 Dec in UTC.
    expect(daysUntil('2026-12-05', new Date(2026, 11, 4, 8))).toBe(1);
  });

  it.each(['bad', '', '2026-02-30', '2026-13-01', '2026-1-5', '2026-12-03T00:00'])(
    '%j is null',
    (value) => {
      expect(daysUntil(value, new Date(2026, 11, 3, 12))).toBeNull();
    },
  );
});
