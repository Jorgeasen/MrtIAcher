import { describe, expect, it } from 'vitest';
import { normalizeAnswer, overusedOptions, scoreTask } from './taskScoring';
import type { ScorableTask } from './taskScoring';

const matching = (over: Partial<ScorableTask> = {}): ScorableTask => ({
  type: 'matching',
  items: ['A', 'B', 'C', 'D', 'E', 'F'].map((k, i) => ({ id: String(i + 1), accepted: [k] })),
  reusableOptions: false,
  penaltyPerExtraAnswer: 1,
  ...over,
});

describe('normalizeAnswer', () => {
  it('lowercases, trims and strips edge punctuation', () => {
    expect(normalizeAnswer('  Kitchen. ')).toBe('kitchen');
    expect(normalizeAnswer('New   York')).toBe('new york');
    expect(normalizeAnswer('¿Paris?')).toBe('paris');
  });
});

describe('scoreTask sentence-completion', () => {
  const task: ScorableTask = {
    type: 'sentence-completion',
    items: [{ id: '1', accepted: ['colour', 'color'] }],
    reusableOptions: false,
    penaltyPerExtraAnswer: 0,
    maxWordsPerAnswer: 1,
  };
  it('accepts variants ignoring case', () => {
    expect(scoreTask(task, { '1': 'COLOR' }).correct).toBe(1);
  });
  it('rejects more words than the maximum', () => {
    expect(scoreTask(task, { '1': 'the colour' }).items[0]?.status).toBe('incorrect');
  });
  it('marks empty and missing as unanswered', () => {
    expect(scoreTask(task, { '1': '' }).items[0]?.status).toBe('unanswered');
    expect(scoreTask(task, {}).items[0]?.status).toBe('unanswered');
  });
});

describe('scoreTask matching', () => {
  const answers = { '1': 'A', '2': 'A', '3': 'A', '4': 'D', '5': 'E', '6': 'F' };
  it('penalises extra uses of a non-reusable option', () => {
    const s = scoreTask(matching(), answers);
    expect(s.correct).toBe(4);
    expect(s.extraAnswers).toBe(2);
    expect(s.penalty).toBe(2);
    expect(s.points).toBe(2);
    expect(s.maxPoints).toBe(6);
  });
  it('never goes below 0', () => {
    const s = scoreTask(matching(), { '1': 'B', '2': 'B', '3': 'B', '4': 'B', '5': 'B', '6': 'B' });
    expect(s.points).toBe(0);
  });
  it('has no extra answers with reusable options', () => {
    const task = matching({
      reusableOptions: true,
      items: ['A', 'B', 'A', 'C', 'A'].map((k, i) => ({ id: String(i + 1), accepted: [k] })),
    });
    const s = scoreTask(task, { '1': 'A', '2': 'A', '3': 'A', '4': 'A', '5': 'A' });
    expect(s.extraAnswers).toBe(0);
    expect(s.points).toBe(3);
  });
  it('overusedOptions lists options used in more than one item', () => {
    expect(overusedOptions(matching(), answers)).toEqual(['A']);
    expect(overusedOptions(matching({ reusableOptions: true }), answers)).toEqual([]);
  });
});
