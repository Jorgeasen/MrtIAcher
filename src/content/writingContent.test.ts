import { describe, expect, it } from 'vitest';
import { writingFixture } from '../test/fixtures/writing';
import { getExamSpec } from './examSpecs';
import { checkWritingAgainstExamSpec, writingTaskSchema } from './writingContent';

const PRODUCTION = 'b1-writing-written-production-0001';
const COPRODUCTION = 'b1-writing-written-coproduction-mediation-0001';

function messages(input: unknown): string[] {
  const result = writingTaskSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')} ${i.message}`);
}

describe('writingTaskSchema', () => {
  it('accepts a valid production and a valid coproduction', () => {
    expect(messages(writingFixture(PRODUCTION))).toEqual([]);
    expect(messages(writingFixture(COPRODUCTION))).toEqual([]);
  });

  it('needs exactly three points', () => {
    const task = writingFixture(PRODUCTION);
    task.points = ['One.', 'Two.'];
    expect(messages(task).join('\n')).toContain('points');
  });

  it('rejects a coproduction without infographic', () => {
    const task = writingFixture(COPRODUCTION);
    delete task.infographic;
    expect(messages(task).join('\n')).toContain('infographic');
  });

  it('rejects an infographic without sections', () => {
    const task = writingFixture(COPRODUCTION);
    (task.infographic as { sections: unknown[] }).sections = [];
    expect(messages(task).join('\n')).toContain('infographic.sections');
  });

  it('rejects coproduction fields on a production task', () => {
    const task = { ...writingFixture(PRODUCTION), mediationFocus: 'x' };
    expect(messages(task).length).toBeGreaterThan(0);
  });

  it('accepts a coproduction without the optional marker-only mediationKey', () => {
    const task = writingFixture(COPRODUCTION);
    expect(task.mediationKey).toEqual(expect.any(String));
    delete task.mediationKey;
    expect(messages(task)).toEqual([]);
  });

  it('rejects a blank mediationKey', () => {
    const task = { ...writingFixture(COPRODUCTION), mediationKey: '  ' };
    expect(messages(task).join('\n')).toContain('mediationKey');
  });

  it('rejects a mediationKey on a production task', () => {
    const task = { ...writingFixture(PRODUCTION), mediationKey: 'x' };
    expect(messages(task).length).toBeGreaterThan(0);
  });

  it('rejects word limits in the content (they come from the exam spec)', () => {
    const task = { ...writingFixture(PRODUCTION), wordsMin: 125 };
    expect(messages(task).length).toBeGreaterThan(0);
  });

  it('rejects an activity other than writing', () => {
    expect(messages({ ...writingFixture(PRODUCTION), activity: 'reading' }).length).toBeGreaterThan(
      0,
    );
  });

  it('requires the id to follow <level>-writing-<type>-NNNN', () => {
    const task = {
      ...writingFixture(PRODUCTION),
      id: 'b1-writing-written-coproduction-mediation-0001',
    };
    expect(messages(task).join('\n')).toContain('id');
  });
});

describe('checkWritingAgainstExamSpec', () => {
  const b1 = getExamSpec('B1');
  const parse = (data: unknown) => writingTaskSchema.parse(data);

  it('accepts tasks that match their slot', () => {
    expect(checkWritingAgainstExamSpec(parse(writingFixture(PRODUCTION)), b1)).toEqual([]);
    expect(checkWritingAgainstExamSpec(parse(writingFixture(COPRODUCTION)), b1)).toEqual([]);
  });

  it('fails when the slot does not exist', () => {
    const task = parse({ ...writingFixture(PRODUCTION), slot: 'writing-9' });
    expect(checkWritingAgainstExamSpec(task, b1).join('\n')).toMatch(/slot — 'writing-9'/);
  });

  it('fails when the slot type does not match', () => {
    const task = parse({ ...writingFixture(PRODUCTION), slot: 'writing-2' });
    expect(checkWritingAgainstExamSpec(task, b1).join('\n')).toMatch(/type — slot 'writing-2'/);
  });

  it('fails when the level does not match', () => {
    const task = parse(writingFixture(PRODUCTION));
    expect(checkWritingAgainstExamSpec(task, getExamSpec('B2')).join('\n')).toMatch(/level/);
  });
});
