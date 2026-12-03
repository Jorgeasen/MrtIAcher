import { describe, expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import { speakingFixtureFiles } from '../../test/fixtures/speaking';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import { buildMarkContext } from './markContext';

const catalog = createContentCatalog({ ...speakingFixtureFiles, ...writingFixtureFiles });
const MEDIATION_CRITERIA = ['mediation-task', 'mediation-strategies'];

describe('buildMarkContext', () => {
  const ctx = buildMarkContext('B1', catalog);

  it('classifies writing tasks; the coproduction also carries the mediation criteria', () => {
    expect(ctx.criteriaOf('b1-writing-written-production-0001')).toMatchObject({
      part: 'written-production',
      mediation: [],
    });
    const co = ctx.criteriaOf('b1-writing-written-coproduction-mediation-0001');
    expect(co?.part).toBe('coproduction');
    expect(co?.own.length).toBeGreaterThan(0);
    expect(co?.mediation).toEqual(MEDIATION_CRITERIA);
  });

  it('classifies speaking tasks; oral mediation only has mediation criteria', () => {
    const mono = ctx.criteriaOf('b1-speaking-oral-monologue-0001');
    expect(mono?.part).toBe('monologue');
    expect(mono?.own).toContain('phonological-control');
    expect(ctx.criteriaOf('b1-mediation-oral-mediation-0001')).toEqual({
      part: 'oral-mediation',
      own: [],
      mediation: MEDIATION_CRITERIA,
    });
  });

  it('knows nothing of unknown tasks or tasks of another level', () => {
    expect(ctx.criteriaOf('nope')).toBeUndefined();
    expect(
      buildMarkContext('B2', catalog).criteriaOf('b1-speaking-oral-monologue-0001'),
    ).toBeUndefined();
  });

  it('exposes the spec pass rule', () => {
    expect(ctx.spec.passRule.minPerActivity).toBe(5);
    expect(ctx.spec.activities.writing.maxRawScore).toBe(80);
  });
});
