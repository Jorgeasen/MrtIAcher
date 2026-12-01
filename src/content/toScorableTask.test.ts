import { describe, expect, it } from 'vitest';
import { taskContentSchema } from './taskContent';
import type { TaskSpec } from './examSpec';
import { toScorableTask } from './toScorableTask';
import { fixtureTask } from '../test/fixtures/content';

const parse = (id: string) => taskContentSchema.parse(fixtureTask(id));
const spec = (over: Partial<TaskSpec>): TaskSpec => ({
  id: 'x',
  type: 'reading-matching' as TaskSpec['type'],
  maxScore: 6,
  ...over,
});

describe('toScorableTask', () => {
  it('matching: keys, reusable flag and penalty', () => {
    const c = parse('b1-reading-matching-0001');
    const s = toScorableTask(c, spec({ penaltyPerExtraAnswer: 1 }));
    if (c.type !== 'matching') throw new Error('fixture');
    expect(s.type).toBe('matching');
    expect(s.reusableOptions).toBe(c.reusableOptions);
    expect(s.penaltyPerExtraAnswer).toBe(1);
    expect(s.items).toEqual(c.items.map((i) => ({ id: i.id, accepted: [i.answer] })));
  });
  it('gapped-text: keys, not reusable', () => {
    const c = parse('b1-reading-gapped-text-0001');
    const s = toScorableTask(c, spec({}));
    if (c.type !== 'gapped-text') throw new Error('fixture');
    expect(s.reusableOptions).toBe(false);
    expect(s.penaltyPerExtraAnswer).toBe(0);
    expect(s.items).toEqual(c.items.map((i) => ({ id: i.id, accepted: [i.answer] })));
  });
  it('multiple-choice: keys', () => {
    const c = parse('b1-reading-multiple-choice-0001');
    const s = toScorableTask(c, spec({}));
    if (c.type !== 'multiple-choice') throw new Error('fixture');
    expect(s.reusableOptions).toBe(false);
    expect(s.items).toEqual(c.items.map((i) => ({ id: i.id, accepted: [i.answer] })));
  });
  it('sentence-completion: variants and max words', () => {
    const c = parse('b1-listening-sentence-completion-0001');
    const s = toScorableTask(c, spec({ maxWordsPerAnswer: 2 }));
    if (c.type !== 'sentence-completion') throw new Error('fixture');
    expect(s.maxWordsPerAnswer).toBe(2);
    expect(s.items).toEqual(c.items.map((i) => ({ id: i.id, accepted: i.answers })));
  });
});
