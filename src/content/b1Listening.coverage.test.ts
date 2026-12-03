import { describe, expect, it } from 'vitest';
import { defaultCatalog } from './contentCatalog';
import { slotCoverage } from './coverage';

describe('B1 listening content', () => {
  it('B1 listening has 8 tasks per slot and no repeated topic', () => {
    const coverage = slotCoverage(defaultCatalog.listRefs('B1', 'listening'), [
      'listening-1',
      'listening-2',
      'listening-3',
    ]);
    expect(coverage.counts).toEqual({ 'listening-1': 8, 'listening-2': 8, 'listening-3': 8 });
    expect(coverage.duplicateTopics).toEqual([]);
  });
});
