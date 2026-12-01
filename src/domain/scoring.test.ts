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
