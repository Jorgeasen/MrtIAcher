import { afterEach, describe, expect, it, vi } from 'vitest';
import { practiceDays, streak } from './streak';
import { attempt } from '../../test/progressFixtures';

afterEach(() => vi.unstubAllEnvs());

function at(y: number, m: number, d: number, h = 12): number {
  return new Date(y, m, d, h).getTime();
}

describe('practiceDays', () => {
  it('an attempt and a review on the same local day count once; unfinished attempts do not', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    const days = practiceDays(
      [
        attempt({ id: 'a', activity: 'reading', finishedAt: at(2026, 11, 1, 9) }),
        attempt({ id: 'b', activity: 'reading', status: 'abandoned', finishedAt: at(2026, 10, 1) }),
      ],
      [{ reviewedAt: at(2026, 11, 1, 22) }, { reviewedAt: at(2026, 11, 2, 8) }],
    );
    expect([...days].sort()).toEqual([at(2026, 11, 1, 0), at(2026, 11, 2, 0)]);
  });

  it('uses the local day, not UTC', () => {
    vi.stubEnv('TZ', 'Pacific/Auckland');
    // 08:00 local (UTC+13) on 1 Dec is 19:00 on 30 Nov in UTC
    const days = practiceDays([], [{ reviewedAt: at(2026, 11, 1, 8) }]);
    expect(new Date(at(2026, 11, 1, 8)).getUTCDate()).toBe(30);
    expect([...days]).toEqual([at(2026, 11, 1, 0)]);
  });
});

describe('streak', () => {
  const now = at(2026, 11, 2, 10);
  const day = (offset: number) => at(2026, 11, 2 + offset, 0);

  it('counts consecutive days up to today', () => {
    expect(streak(new Set([day(0), day(-1), day(-2)]), now)).toBe(3);
  });

  it('stays alive when today has no practice yet but yesterday had', () => {
    expect(streak(new Set([day(-1), day(-2)]), now)).toBe(2);
  });

  it('a gap breaks it, and no recent practice is 0', () => {
    expect(streak(new Set([day(0), day(-2), day(-3)]), now)).toBe(1);
    expect(streak(new Set([day(-2)]), now)).toBe(0);
    expect(streak(new Set(), now)).toBe(0);
  });

  it('works across the DST change', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    // DST ended on 25 Oct 2026 (a 25-hour day)
    const days = new Set([at(2026, 9, 24, 0), at(2026, 9, 25, 0), at(2026, 9, 26, 0)]);
    expect(streak(days, at(2026, 9, 26, 15))).toBe(3);
  });

  it('works across the spring DST change (a 23-hour day)', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    // DST started on 29 Mar 2026
    const days = new Set([at(2026, 2, 28, 0), at(2026, 2, 29, 0), at(2026, 2, 30, 0)]);
    expect(streak(days, at(2026, 2, 30, 15))).toBe(3);
  });
});
