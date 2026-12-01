import { describe, expect, it } from 'vitest';
import { LEVELS } from '../domain/types';
import { getExamSpec } from './examSpecs';

describe('getExamSpec', () => {
  it('returns a valid spec for B1 and B2', () => {
    expect(() => getExamSpec('B1')).not.toThrow();
    expect(() => getExamSpec('B2')).not.toThrow();
    expect(getExamSpec('B1').level).toBe('B1');
    expect(getExamSpec('B2').level).toBe('B2');
  });

  it('has the level-dependent durations', () => {
    expect(getExamSpec('B1').activities.reading.durationMinutes).toBe(60);
    expect(getExamSpec('B2').activities.reading.durationMinutes).toBe(75);
    expect(getExamSpec('B1').activities.listening.durationMinutes).toBe(45);
    expect(getExamSpec('B2').activities.listening.durationMinutes).toBe(45);
  });

  it('has the level-dependent word ranges for writing', () => {
    const range = (level: 'B1' | 'B2', id: string) => {
      const task = getExamSpec(level).activities.writing.tasks.find((t) => t.id === id);
      return [task?.wordsMin, task?.wordsMax];
    };
    expect(range('B1', 'writing-1')).toEqual([125, 150]);
    expect(range('B1', 'writing-2')).toEqual([100, 125]);
    expect(range('B2', 'writing-1')).toEqual([150, 175]);
    expect(range('B2', 'writing-2')).toEqual([125, 150]);
  });

  it.each(LEVELS)('has the official raw maximums for %s', (level) => {
    const { activities } = getExamSpec(level);
    expect(activities.reading.maxRawScore).toBe(26);
    expect(activities.listening.maxRawScore).toBe(26);
    expect(activities.writing.maxRawScore).toBe(80);
    expect(activities.speaking.maxRawScore).toBe(200);
    expect(activities.mediation.maxRawScore).toBe(40);
  });

  it.each(LEVELS)('has the rubric bands for %s', (level) => {
    expect(getExamSpec(level).rubricBands).toEqual([10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0]);
  });
});
