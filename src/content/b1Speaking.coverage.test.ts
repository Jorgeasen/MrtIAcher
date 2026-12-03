import { describe, expect, it } from 'vitest';
import { defaultCatalog } from './contentCatalog';
import { slotCoverage } from './coverage';

describe('B1 speaking and oral mediation content', () => {
  it('B1 oral section has 8 tasks per slot and no repeated topic', () => {
    // The oral section combines speaking and oral mediation, so topics must differ across all three slots.
    const refs = [
      ...defaultCatalog.listRefs('B1', 'speaking'),
      ...defaultCatalog.listRefs('B1', 'mediation'),
    ];
    const coverage = slotCoverage(refs, ['speaking-1', 'speaking-2', 'mediation-oral']);
    expect(coverage.counts).toEqual({ 'speaking-1': 8, 'speaking-2': 8, 'mediation-oral': 8 });
    expect(coverage.duplicateTopics).toEqual([]);
  });
});
