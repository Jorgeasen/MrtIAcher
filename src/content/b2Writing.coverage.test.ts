import { describe, expect, it } from 'vitest';
import { defaultCatalog } from './contentCatalog';
import { slotCoverage } from './coverage';

describe('B2 writing content', () => {
  it('B2 writing has 8 tasks per slot and no repeated topic', () => {
    const coverage = slotCoverage(defaultCatalog.listRefs('B2', 'writing'), [
      'writing-1',
      'writing-2',
    ]);
    expect(coverage.counts).toEqual({ 'writing-1': 8, 'writing-2': 8 });
    expect(coverage.duplicateTopics).toEqual([]);
  });
});
