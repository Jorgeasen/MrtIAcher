import { describe, expect, it } from 'vitest';
import { FIXTURE_IDS, fixtureTask } from '../test/fixtures/content';
import { getExamSpec } from './examSpecs';
import { OBJECTIVE_TASK_TYPES, checkAgainstExamSpec, taskContentSchema } from './taskContent';

type Item = Record<string, unknown>;
const items = (t: Record<string, unknown>) => t.items as Item[];

function messages(raw: unknown): string {
  const result = taskContentSchema.safeParse(raw);
  return result.success
    ? ''
    : result.error.issues.map((i) => `${i.path.join('.')} — ${i.message}`).join('\n');
}

describe('OBJECTIVE_TASK_TYPES', () => {
  it('lists the four objective types', () => {
    expect([...OBJECTIVE_TASK_TYPES]).toEqual([
      'matching',
      'gapped-text',
      'multiple-choice',
      'sentence-completion',
    ]);
  });
});

describe('taskContentSchema', () => {
  it.each(FIXTURE_IDS)('accepts fixture %s', (id) => {
    expect(messages(fixtureTask(id))).toBe('');
  });

  it('rejects a matching answer that is not an option id', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    items(t)[0]!.answer = 'Z';
    expect(messages(t)).toMatch(/answer/);
  });

  it('rejects a gapped-text answer that is not a candidate id', () => {
    const t = fixtureTask('b1-reading-gapped-text-0001');
    items(t)[0]!.answer = 'Z';
    expect(messages(t)).toMatch(/answer/);
  });

  it('rejects a multiple-choice answer that is not an option id', () => {
    const t = fixtureTask('b1-reading-multiple-choice-0001');
    items(t)[0]!.answer = 'D';
    expect(messages(t)).toMatch(/answer/);
  });

  it('rejects an empty explanation', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    items(t)[2]!.explanation = '  ';
    expect(messages(t)).toMatch(/explanation/);
  });

  it('rejects a non-reusable matching that uses an option twice in its key', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    items(t)[1]!.answer = items(t)[0]!.answer;
    expect(messages(t)).toMatch(/reusableOptions/);
  });

  it('accepts a reusable matching that repeats options', () => {
    const t = fixtureTask('b1-listening-matching-0003');
    expect(t.reusableOptions).toBe(true);
    const keys = items(t).map((i) => i.answer);
    expect(new Set(keys).size).toBeLessThan(keys.length);
    expect(messages(t)).toBe('');
  });

  it('rejects a gap in the text without an item', () => {
    const t = fixtureTask('b1-reading-gapped-text-0001');
    items(t).pop();
    expect(messages(t)).toMatch(/gap/);
  });

  it('rejects an item without a gap in the text', () => {
    const t = fixtureTask('b1-reading-gapped-text-0001');
    items(t).push({ id: 'g99', answer: 'A', explanation: 'x' });
    expect(messages(t)).toMatch(/g99/);
  });

  it('rejects multiple-choice items with a number of options other than 3', () => {
    const t = fixtureTask('b1-reading-multiple-choice-0001');
    (items(t)[0]!.options as unknown[]).pop();
    expect(messages(t)).toMatch(/options/);
  });

  it('rejects sentence-completion without answers', () => {
    const t = fixtureTask('b1-listening-sentence-completion-0001');
    items(t)[0]!.answers = [];
    expect(messages(t)).toMatch(/answers/);
    delete items(t)[0]!.answers;
    expect(messages(t)).toMatch(/answers/);
  });

  it('rejects a sentence-completion prompt without a blank', () => {
    const t = fixtureTask('b1-listening-sentence-completion-0001');
    items(t)[0]!.prompt = 'No blank here';
    expect(messages(t)).toMatch(/___/);
  });

  it('rejects a sentence-completion prompt with more than one blank', () => {
    const t = fixtureTask('b1-listening-sentence-completion-0001');
    items(t)[0]!.prompt = 'A ___ and a ___ (1).';
    expect(messages(t)).toMatch(/exactly one blank/);
  });

  it('rejects listening without an audio stimulus', () => {
    const t = fixtureTask('b1-listening-matching-0002');
    delete t.stimulus;
    expect(messages(t)).toMatch(/stimulus/);
    t.stimulus = { kind: 'text', paragraphs: [{ text: 'A text.' }] };
    expect(messages(t)).toMatch(/stimulus/);
  });

  it('rejects reading with an audio stimulus', () => {
    const t = fixtureTask('b1-reading-multiple-choice-0001');
    t.stimulus = fixtureTask('b1-listening-matching-0002').stimulus;
    expect(messages(t)).toMatch(/stimulus/);
  });

  it('rejects reading multiple-choice and gapped-text without a text', () => {
    for (const id of ['b1-reading-multiple-choice-0001', 'b1-reading-gapped-text-0001']) {
      const t = fixtureTask(id);
      delete t.stimulus;
      expect(messages(t)).toMatch(/stimulus/);
    }
  });

  it('rejects an id that is not <level>-<activity>-<type>-NNNN', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    for (const id of [
      'b1-reading-gapped-text-0001',
      'b2-reading-matching-0001',
      'b1-listening-matching-0001',
      'matching-0001',
      'b1-reading-matching-1',
    ]) {
      t.id = id;
      expect(messages(t)).toMatch(/id must look like 'b1-reading-matching-NNNN'/);
    }
  });

  it('accepts an optional properNouns list and rejects a malformed one', () => {
    const t = fixtureTask('b1-listening-matching-0002');
    t.properNouns = ['Maria', 'Smith'];
    expect(messages(t)).toBe('');
    t.properNouns = [''];
    expect(messages(t)).toMatch(/properNouns/);
    t.properNouns = 'Maria';
    expect(messages(t)).toMatch(/properNouns/);
  });

  it('rejects a bad scriptHash and a non-original source', () => {
    const t = fixtureTask('b1-listening-matching-0002');
    (t.stimulus as Record<string, unknown>).scriptHash = 'abc';
    expect(messages(t)).toMatch(/scriptHash/);
    const u = fixtureTask('b1-reading-matching-0001');
    u.source = { origin: 'official', author: 'x' };
    expect(messages(u)).toMatch(/source/);
  });
});

describe('checkAgainstExamSpec', () => {
  const spec = getExamSpec('B1');
  const check = (raw: Record<string, unknown>) =>
    checkAgainstExamSpec(taskContentSchema.parse(raw), spec).join('\n');

  it.each(FIXTURE_IDS)('accepts fixture %s', (id) => {
    expect(check(fixtureTask(id))).toBe('');
  });

  it('reports a type that does not match the slot', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    t.slot = 'reading-2';
    expect(check(t)).toMatch(/type/);
  });

  it('reports a number of items that does not match the slot', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    items(t).pop();
    expect(check(t)).toMatch(/items/);
  });

  it('reports a number of distractors that does not match the slot', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    (t.options as unknown[]).push({ id: 'Z', text: 'Extra' });
    expect(check(t)).toMatch(/distractors/);
    const g = fixtureTask('b1-reading-gapped-text-0001');
    (g.candidates as unknown[]).pop();
    expect(check(g)).toMatch(/distractors/);
  });

  it('does not count distractors when options are reusable', () => {
    const t = fixtureTask('b1-listening-matching-0003');
    expect(t.reusableOptions).toBe(true);
    expect(check(t)).toBe('');
  });

  it('reports an unknown slot', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    t.slot = 'reading-9';
    expect(check(t)).toMatch(/slot/);
  });

  it('reports a slot of another activity', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    t.slot = 'listening-1';
    expect(check(t)).toMatch(/slot/);
  });

  it('reports sentence-completion answers that are empty once normalised', () => {
    const t = fixtureTask('b1-listening-sentence-completion-0001');
    items(t)[0]!.answers = ['bag', ' ... '];
    expect(check(t)).toMatch(/items.0.answers.1 — .*empty/);
  });

  it('reports sentence-completion answers longer than the slot allows', () => {
    const t = fixtureTask('b1-listening-sentence-completion-0001');
    items(t)[1]!.answers = ['bag', 'big Bag.'];
    expect(check(t)).toMatch(/items.1.answers.1 — .*2 words.*1/);
  });

  it('reports a level that differs from the spec', () => {
    const t = fixtureTask('b1-reading-matching-0001');
    t.level = 'B2';
    t.id = 'b2-reading-matching-0001';
    expect(check(t)).toMatch(/level/);
  });
});
