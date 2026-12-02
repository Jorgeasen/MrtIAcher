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

describe('getExamSpec (milestone 3 fields)', () => {
  const task = (level: 'B1' | 'B2', activity: 'reading' | 'listening', id: string) =>
    getExamSpec(level).activities[activity].tasks.find((t) => t.id === id);

  it('B1 reading-2 has 2 distractors and a penalty of 1', () => {
    expect(task('B1', 'reading', 'reading-2')?.distractors).toBe(2);
    expect(task('B1', 'reading', 'reading-2')?.penaltyPerExtraAnswer).toBe(1);
    expect(task('B1', 'reading', 'reading-2')?.assumption).toEqual(expect.any(String));
  });

  it('B2 reading-2 has 5 options', () => {
    expect(task('B2', 'reading', 'reading-2')?.options).toBe(5);
  });

  it.each(LEVELS)('listening tasks of %s have the guided-flow timings', (level) => {
    for (const t of getExamSpec(level).activities.listening.tasks) {
      expect(t.readingTimeSeconds).toBe(120);
      expect(t.reviewTimeSeconds).toBe(60);
      expect(t.maxTaskMinutes).toBe(15);
      expect(t.pauseBetweenPlaysSeconds).toBeGreaterThan(0);
      expect(t.assumption).toEqual(expect.any(String));
    }
  });

  it('has the official maximum number of words of the reading section', () => {
    expect(getExamSpec('B1').activities.reading.maxWords).toBe(1800);
    expect(getExamSpec('B2').activities.reading.maxWords).toBe(2250);
  });
});

describe('getExamSpec (oral preparation time)', () => {
  const slot = (level: 'B1' | 'B2', activity: 'speaking' | 'mediation', id: string) =>
    getExamSpec(level).activities[activity].tasks.find((t) => t.id === id);

  it.each(LEVELS)('%s has the practice preparation time of each oral slot', (level) => {
    const monologue = slot(level, 'speaking', 'speaking-1');
    const dialogue = slot(level, 'speaking', 'speaking-2');
    const mediation = slot(level, 'mediation', 'mediation-oral');
    expect(monologue?.prepMinutes).toBe(8);
    expect(dialogue?.prepMinutes).toBe(7);
    expect(mediation?.prepMinutes).toBe(5);
    for (const task of [monologue, dialogue, mediation]) {
      expect(task?.assumption).toMatch(/prep/i);
    }
  });

  it.each(LEVELS)('%s gives 20 minutes to prepare the three oral tasks', (level) => {
    const { speaking, mediation } = getExamSpec(level).activities;
    expect(speaking.prepMinutes).toBe(20);
    const sum =
      (slot(level, 'speaking', 'speaking-1')?.prepMinutes ?? 0) +
      (slot(level, 'speaking', 'speaking-2')?.prepMinutes ?? 0) +
      (slot(level, 'mediation', 'mediation-oral')?.prepMinutes ?? 0);
    expect(sum).toBe(speaking.prepMinutes);
    expect(mediation.prepMinutes).toBeUndefined();
  });
});
