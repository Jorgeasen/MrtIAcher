import { describe, expect, it } from 'vitest';
import { slotCoverage } from './coverage';
import type { TaskRef } from '../domain/taskSelection';

const ref = (id: string, slot: string, topic: string): TaskRef => ({
  id,
  slot,
  type: 'matching',
  topic,
});

describe('slotCoverage', () => {
  it('counts tasks per slot', () => {
    const refs = [ref('a', 's1', 'x'), ref('b', 's1', 'y'), ref('c', 's2', 'z')];
    expect(slotCoverage(refs, ['s1', 's2', 's3']).counts).toEqual({ s1: 2, s2: 1, s3: 0 });
  });
  it('lists topics used by more than one task', () => {
    const refs = [
      ref('a', 's1', 'Travel'),
      ref('b', 's2', ' travel '),
      ref('c', 's2', 'food'),
      ref('d', 's3', 'Sport'),
      ref('e', 's3', 'sport'),
    ];
    expect(slotCoverage(refs, ['s1', 's2', 's3']).duplicateTopics).toEqual(['sport', 'travel']);
  });
  it('treats hyphens as spaces and ignores case when finding duplicate topics', () => {
    const refs = [ref('a', 's1', 'free-time'), ref('b', 's2', 'Free time')];
    expect(slotCoverage(refs, ['s1', 's2']).duplicateTopics).toEqual(['free time']);
  });
  it('reports no duplicates when every topic is distinct', () => {
    expect(
      slotCoverage([ref('a', 's1', 'x'), ref('b', 's1', 'y')], ['s1']).duplicateTopics,
    ).toEqual([]);
  });
});
