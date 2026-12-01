import { describe, expect, it } from 'vitest';
import { ACTIVITIES, type Activity } from './types';
import {
  computeExamResult,
  mergeExtraordinary,
  planExtraordinary,
  toScaleMark,
  type ActivityMark,
  type PassRule,
} from './scoring';

const RULE: PassRule = {
  scale: 10,
  decimals: 1,
  minPerActivity: 5,
  minMean: 6.5,
  keepThreshold: 6.5,
};

function marksOf(values: ActivityMark[]): Record<Activity, ActivityMark> {
  return {
    reading: values[0]!,
    listening: values[1]!,
    writing: values[2]!,
    speaking: values[3]!,
    mediation: values[4]!,
  };
}

describe('toScaleMark (integer-exact rounding)', () => {
  it('rounds half-way cases correctly on /200', () => {
    expect(toScaleMark(119, 200, RULE)).toBe(6);
    expect(toScaleMark(59, 200, RULE)).toBe(3);
    expect(toScaleMark(47, 200, RULE)).toBe(2.4);
    expect(toScaleMark(191, 200, RULE)).toBe(9.6);
  });

  it('matches exact decimal half-up rounding for every quarter-point raw', () => {
    for (const max of [20, 26, 40, 50, 80, 100, 200]) {
      for (let quarters = 0; quarters <= max * 4; quarters += 1) {
        const raw = quarters / 4;
        // numerator / denominator = raw/max * scale * 10^decimals, all integers
        const numerator = quarters * RULE.scale * 10 ** RULE.decimals;
        const denominator = max * 4;
        const expected = Math.floor((2 * numerator + denominator) / (2 * denominator));
        expect(toScaleMark(raw, max, RULE) * 10 ** RULE.decimals).toBeCloseTo(expected, 9);
        expect(toScaleMark(raw, max, RULE)).toBe(expected / 10 ** RULE.decimals);
      }
    }
  });

  it('a speaking 119/200 mark yields apto with 6.6, 6.6, 6.6, 6.7', () => {
    const speaking = toScaleMark(119, 200, RULE);
    const r = computeExamResult(marksOf([6.6, 6.6, 6.6, speaking, 6.7]), RULE);
    expect(r.outcome).toBe('apto');
  });
});

describe('toScaleMark', () => {
  it('convierte linealmente', () => {
    expect(toScaleMark(13, 26, RULE)).toBe(5);
    expect(toScaleMark(26, 26, RULE)).toBe(10);
    expect(toScaleMark(0, 26, RULE)).toBe(0);
    expect(toScaleMark(17, 26, RULE)).toBe(6.5);
    expect(toScaleMark(52, 80, RULE)).toBe(6.5);
  });
  it('lanza RangeError con entradas inválidas', () => {
    expect(() => toScaleMark(-1, 26, RULE)).toThrow(RangeError);
    expect(() => toScaleMark(27, 26, RULE)).toThrow(RangeError);
    expect(() => toScaleMark(NaN, 26, RULE)).toThrow(RangeError);
    expect(() => toScaleMark(5, 0, RULE)).toThrow(RangeError);
  });
});

describe('computeExamResult', () => {
  it('cinco 6.5 son apto', () => {
    const r = computeExamResult(marksOf([6.5, 6.5, 6.5, 6.5, 6.5]), RULE);
    expect(r.mean).toBe(6.5);
    expect(r.outcome).toBe('apto');
  });
  it('la media no se redondea para decidir', () => {
    const a = computeExamResult(marksOf([5, 5, 5, 8, 9.5]), RULE);
    expect(a.mean).toBe(6.5);
    expect(a.outcome).toBe('apto');
    const b = computeExamResult(marksOf([5, 5, 5, 8, 9.4]), RULE);
    expect(b.mean).toBe(6.48);
    expect(b.outcome).toBe('no-apto');
  });
  it('tolera error de coma flotante', () => {
    const r = computeExamResult(marksOf([6.6, 6.6, 6.6, 6.6, 6.1]), RULE);
    expect(r.mean).toBe(6.5);
    expect(r.outcome).toBe('apto');
  });
  it('mínimo por actividad', () => {
    const r = computeExamResult(marksOf([4.9, 10, 10, 10, 10]), RULE);
    expect(r.outcome).toBe('no-apto');
    expect(r.activities.reading.outcome).toBe('failed');
  });
  it('pendiente', () => {
    const r = computeExamResult(marksOf([8, 8, 'pending', 8, 8]), RULE);
    expect(r.outcome).toBe('pending');
    expect(r.mean).toBeNull();
  });
  it('ausente es no-apto aunque haya pendientes', () => {
    expect(computeExamResult(marksOf([8, 8, 8, 'absent', 8]), RULE).outcome).toBe('no-apto');
    expect(computeExamResult(marksOf([8, 8, 'pending', 'absent', 8]), RULE).outcome).toBe(
      'no-apto',
    );
  });
  it('notas fuera de rango lanzan RangeError', () => {
    expect(() => computeExamResult(marksOf([10.5, 8, 8, 8, 8]), RULE)).toThrow(RangeError);
    expect(() => computeExamResult(marksOf([-0.1, 8, 8, 8, 8]), RULE)).toThrow(RangeError);
  });
});

describe('computeExamResult float tolerance', () => {
  it('accepts a mean of exactly 6.5 whose float sum is just below 32.5', () => {
    let found: number[] | undefined;
    const vals = [5, 5.1, 5.2, 5.3, 5.4, 5.5, 6, 6.1, 6.2, 6.3, 6.4, 6.5, 7, 7.1, 7.2, 7.3, 7.4];
    outer: for (const a of vals)
      for (const b of vals)
        for (const c of vals)
          for (const d of vals)
            for (const e of vals) {
              const exact = Math.round((a + b + c + d + e) * 10);
              if (exact !== 325) continue;
              if (a + b + c + d + e < 32.5) {
                found = [a, b, c, d, e];
                break outer;
              }
            }
    expect(found).toBeDefined();
    const [a, b, c, d, e] = found!;
    expect(a! + b! + c! + d! + e!).toBeLessThan(32.5);
    expect(computeExamResult(marksOf(found!), RULE).outcome).toBe('apto');
  });
});

describe('planExtraordinary', () => {
  it('decide por actividad', () => {
    const ord = computeExamResult(marksOf([7, 5.5, 4, 'absent', 6.5]), RULE);
    const plan = planExtraordinary(ord, RULE);
    expect(ACTIVITIES.map((a) => plan[a])).toEqual([
      'kept',
      'optional',
      'mandatory',
      'mandatory',
      'kept',
    ]);
  });
  it('lanza con pendientes', () => {
    const ord = computeExamResult(marksOf([7, 7, 'pending', 7, 7]), RULE);
    expect(() => planExtraordinary(ord, RULE)).toThrow();
  });
});

describe('mergeExtraordinary with optional retakes', () => {
  // listening 5.5 is optional (>=5, <6.5); mean 6.3 so the June result is no-apto
  const ord = computeExamResult(marksOf([6.5, 5.5, 6.5, 6.5, 6.5]), RULE);
  it('optional + absent keeps the June mark', () => {
    const r = mergeExtraordinary(ord, { listening: 'absent' }, RULE);
    expect(r.activities.listening.mark).toBe(5.5);
  });
  it('optional + pending with a no-apto June result is pending', () => {
    expect(ord.outcome).toBe('no-apto');
    const r = mergeExtraordinary(ord, { listening: 'pending' }, RULE);
    expect(r.activities.listening.mark).toBe('pending');
    expect(r.outcome).toBe('pending');
  });
  it('optional + pending with an already-apto June result is apto', () => {
    const apto = computeExamResult(marksOf([9, 6, 9, 9, 9]), RULE);
    expect(apto.outcome).toBe('apto');
    const r = mergeExtraordinary(apto, { listening: 'pending' }, RULE);
    expect(r.outcome).toBe('apto');
  });
  it('mandatory + pending is pending', () => {
    const failed = computeExamResult(marksOf([7, 4, 7, 7, 7]), RULE);
    const r = mergeExtraordinary(failed, { listening: 'pending' }, RULE);
    expect(r.outcome).toBe('pending');
  });
});

describe('mergeExtraordinary', () => {
  const ord = computeExamResult(marksOf([7, 5.5, 4, 'absent', 6.5]), RULE);
  it('optional no puede bajar', () => {
    const r = mergeExtraordinary(ord, { listening: 5.0, writing: 7, speaking: 7 }, RULE);
    expect(r.activities.listening.mark).toBe(5.5);
  });
  it('optional mejora', () => {
    const r = mergeExtraordinary(ord, { listening: 8, writing: 7, speaking: 7 }, RULE);
    expect(r.activities.listening.mark).toBe(8);
  });
  it('kept se ignora', () => {
    const r = mergeExtraordinary(ord, { reading: 2, mediation: 10, writing: 7, speaking: 7 }, RULE);
    expect(r.activities.reading.mark).toBe(7);
    expect(r.activities.mediation.mark).toBe(6.5);
  });
  it('mandatory ausente cuenta como absent', () => {
    const r = mergeExtraordinary(ord, { writing: 7 }, RULE);
    expect(r.activities.speaking.mark).toBe('absent');
    expect(r.outcome).toBe('no-apto');
  });
});
