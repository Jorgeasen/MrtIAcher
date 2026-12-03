import { describe, expect, it } from 'vitest';
import { defaultCatalog } from './contentCatalog';
import { slotCoverage } from './coverage';

describe('B1 reading content', () => {
  it('B1 reading has 8 tasks per slot and no repeated topic', () => {
    const coverage = slotCoverage(defaultCatalog.listRefs('B1', 'reading'), [
      'reading-1',
      'reading-2',
      'reading-3',
    ]);
    expect(coverage.counts).toEqual({ 'reading-1': 8, 'reading-2': 8, 'reading-3': 8 });
    expect(coverage.duplicateTopics).toEqual([]);
  });
});
