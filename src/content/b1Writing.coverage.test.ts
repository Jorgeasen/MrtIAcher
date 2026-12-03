import { describe, expect, it } from 'vitest';
import { defaultCatalog } from './contentCatalog';
import { slotCoverage } from './coverage';

describe('B1 writing content', () => {
  it('B1 writing has 8 tasks per slot and no repeated topic', () => {
    const coverage = slotCoverage(defaultCatalog.listRefs('B1', 'writing'), [
      'writing-1',
      'writing-2',
    ]);
    expect(coverage.counts).toEqual({ 'writing-1': 8, 'writing-2': 8 });
    expect(coverage.duplicateTopics).toEqual([]);
  });
});
