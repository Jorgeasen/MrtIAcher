import { describe, expect, it } from 'vitest';
import { detectSilences } from './silences';

/** Samples every 100 ms from 0 to `endMs`; quiet (rms 0.01) inside [quietFrom, quietTo), loud (0.5) elsewhere. */
function samples(
  endMs: number,
  quiet: readonly [number, number][],
): { tMs: number; rms: number }[] {
  const out: { tMs: number; rms: number }[] = [];
  for (let tMs = 0; tMs <= endMs; tMs += 100) {
    const isQuiet = quiet.some(([from, to]) => tMs >= from && tMs < to);
    out.push({ tMs, rms: isQuiet ? 0.01 : 0.5 });
  }
  return out;
}

describe('detectSilences', () => {
  it('finds a 3200 ms stretch below the threshold', () => {
    expect(detectSilences(samples(8000, [[1000, 4200]]), 0.05)).toEqual([
      { startMs: 1000, endMs: 4200 },
    ]);
  });

  it('ignores a 2900 ms stretch', () => {
    expect(detectSilences(samples(8000, [[1000, 3900]]), 0.05)).toEqual([]);
  });

  it('honours a custom minimum and finds several stretches, including one at the end', () => {
    expect(
      detectSilences(
        samples(6000, [
          [500, 1500],
          [5000, 7000],
        ]),
        0.05,
        1000,
      ),
    ).toEqual([
      { startMs: 500, endMs: 1500 },
      { startMs: 5000, endMs: 6000 },
    ]);
  });

  it('returns nothing for no samples', () => {
    expect(detectSilences([], 0.05)).toEqual([]);
  });
});
