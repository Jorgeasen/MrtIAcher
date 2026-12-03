import { describe, expect, it } from 'vitest';
import { ANCHOR_BANDS } from '../domain/grading';
import { ANCHOR_KEYS, rubricSchema } from './rubric';
import { createRubrics, getRubric } from './rubrics';

function anchors(): Record<string, string> {
  return Object.fromEntries(ANCHOR_BANDS.map((band) => [String(band), `Descriptor ${band}.`]));
}

function validRubric() {
  return { level: 'B1', written: { accuracy: { anchors: anchors() } } };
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
    delete rubric.written.accuracy.anchors['6.5'];
    expect(messages(rubric).join('\n')).toContain('written.accuracy.anchors.6.5');
  });

  it('rejects an extra anchor', () => {
    const rubric = validRubric();
    rubric.written.accuracy.anchors['5'] = 'Between two anchors.';
    expect(messages(rubric).length).toBeGreaterThan(0);
  });

  it('rejects an unknown criterion and a display name', () => {
    expect(messages({ level: 'B1', written: { Corrección: { anchors: anchors() } } }).length).toBe(
      1,
    );
  });

  it('accepts oral criteria per oral task type', () => {
    const oral = { 'oral-monologue': { accuracy: { anchors: anchors() } } };
    expect(messages({ ...validRubric(), oral })).toEqual([]);
  });

  it('rejects an oral key that is not an oral task type', () => {
    const oral = { 'written-production': { accuracy: { anchors: anchors() } } };
    expect(messages({ ...validRubric(), oral }).length).toBeGreaterThan(0);
  });

  it('rejects the old shape with criteria', () => {
    expect(
      messages({ level: 'B1', criteria: { accuracy: { anchors: anchors() } } }).length,
    ).toBeGreaterThan(0);
  });

  it('rejects a blank descriptor', () => {
    const rubric = validRubric();
    rubric.written.accuracy.anchors['10'] = '  ';
    expect(messages(rubric).join('\n')).toContain('anchors.10');
  });
});

describe('createRubrics', () => {
  it('indexes rubrics by level', () => {
    const rubrics = createRubrics({ '/content/rubrics/b1.json': validRubric() });
    expect(rubrics.B1?.written.accuracy?.anchors['10']).toBe('Descriptor 10.');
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
    expect(Object.keys(getRubric('B1')?.written ?? {}).sort()).toEqual(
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

  it('has the B2 written criteria and the criteria of each oral task type', () => {
    const rubric = getRubric('B2');
    expect(rubric?.level).toBe('B2');
    expect(Object.keys(rubric?.written ?? {}).sort()).toEqual(
      [
        'accuracy',
        'mediation-strategies',
        'mediation-task',
        'organisation',
        'range',
        'task-fulfilment',
      ].sort(),
    );
    const oral = rubric?.oral ?? {};
    expect(Object.keys(oral).sort()).toEqual(['oral-dialogue', 'oral-mediation', 'oral-monologue']);
    expect(Object.keys(oral['oral-monologue'] ?? {}).sort()).toEqual(
      ['accuracy', 'organisation', 'phonological-control', 'range', 'task-fulfilment'].sort(),
    );
    expect(Object.keys(oral['oral-dialogue'] ?? {}).sort()).toEqual(
      ['accuracy', 'interaction', 'phonological-control', 'range', 'task-fulfilment'].sort(),
    );
    expect(Object.keys(oral['oral-mediation'] ?? {}).sort()).toEqual(
      ['mediation-strategies', 'mediation-task'].sort(),
    );
  });
});
