import { describe, expect, it } from 'vitest';
import { ANCHOR_BANDS } from '../domain/grading';
import { ANCHOR_KEYS, rubricSchema } from './rubric';
import { createRubrics, getRubric } from './rubrics';

function anchors(): Record<string, string> {
  return Object.fromEntries(ANCHOR_BANDS.map((band) => [String(band), `Descriptor ${band}.`]));
}

function validRubric() {
  return { level: 'B1', criteria: { accuracy: { anchors: anchors() } } };
}

function messages(input: unknown): string[] {
  const result = rubricSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')} ${i.message}`);
}

describe('rubricSchema', () => {
  it('uses the anchor bands as anchor keys', () => {
    expect([...ANCHOR_KEYS]).toEqual(ANCHOR_BANDS.map(String));
    expect([...ANCHOR_KEYS]).toEqual(['10', '8', '6.5', '4', '1', '0']);
  });

  it('accepts a rubric with the six anchors', () => {
    expect(messages(validRubric())).toEqual([]);
  });

  it('rejects a missing anchor', () => {
    const rubric = validRubric();
    delete rubric.criteria.accuracy.anchors['6.5'];
    expect(messages(rubric).join('\n')).toContain('criteria.accuracy.anchors.6.5');
  });

  it('rejects an extra anchor', () => {
    const rubric = validRubric();
    rubric.criteria.accuracy.anchors['5'] = 'Between two anchors.';
    expect(messages(rubric).length).toBeGreaterThan(0);
  });

  it('rejects an unknown criterion and a display name', () => {
    expect(messages({ level: 'B1', criteria: { Corrección: { anchors: anchors() } } }).length).toBe(
      1,
    );
  });

  it('rejects a blank descriptor', () => {
    const rubric = validRubric();
    rubric.criteria.accuracy.anchors['10'] = '  ';
    expect(messages(rubric).join('\n')).toContain('anchors.10');
  });
});

describe('createRubrics', () => {
  it('indexes rubrics by level', () => {
    const rubrics = createRubrics({ '/content/rubrics/b1.json': validRubric() });
    expect(rubrics.B1?.criteria.accuracy?.anchors['10']).toBe('Descriptor 10.');
    expect(rubrics.B2).toBeUndefined();
  });

  it('throws naming the file when a rubric is invalid', () => {
    expect(() => createRubrics({ '/content/rubrics/b1.json': { level: 'B1' } })).toThrow(
      /\/content\/rubrics\/b1\.json/,
    );
  });

  it('throws when the file name does not match the level', () => {
    expect(() => createRubrics({ '/content/rubrics/b2.json': validRubric() })).toThrow(/level/);
  });
});

describe('getRubric', () => {
  it('has the B1 writing and written mediation criteria', () => {
    expect(Object.keys(getRubric('B1')?.criteria ?? {}).sort()).toEqual(
      [
        'accuracy',
        'mediation-strategies',
        'mediation-task',
        'organisation',
        'range',
        'task-fulfilment',
      ].sort(),
    );
  });
});
