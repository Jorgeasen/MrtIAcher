import { describe, expect, it } from 'vitest';
import { getExamSpec } from '../content/examSpecs';
import { composeSection, selectPracticeTask } from './taskSelection';
import type { TaskRef } from './taskSelection';

const ref = (id: string, slot: string, topic: string): TaskRef => ({
  id,
  slot,
  type: 'matching',
  topic,
});

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('selectPracticeTask', () => {
  const pool = [ref('a', 's', 't1'), ref('b', 's', 't2'), ref('c', 's', 't3')];
  it('never returns a recent task when others exist', () => {
    expect(selectPracticeTask(pool, {}, ['a'], () => 0)?.id).not.toBe('a');
    expect(selectPracticeTask(pool, {}, ['a'], () => 0.99)?.id).not.toBe('a');
  });
  it('returns the least recent when all are recent (recentIds newest first)', () => {
    expect(selectPracticeTask(pool, {}, ['a', 'c', 'b'], () => 0)?.id).toBe('b');
  });
  it('returns the only task not yet recent', () => {
    const eight = Array.from({ length: 8 }, (_, i) => ref(`t${i}`, 's', `topic${i}`));
    const recent = eight.slice(0, 7).map((t) => t.id);
    for (const r of [0, 0.5, 0.99])
      expect(selectPracticeTask(eight, {}, recent, () => r)?.id).toBe('t7');
  });
  it('returns null when the type has no tasks', () => {
    expect(selectPracticeTask(pool, { type: 'gapped-text' }, [], () => 0)).toBeNull();
  });
});

describe('composeSection', () => {
  const slots = ['s1', 's2', 's3'];
  const pool = [
    ref('1a', 's1', 'x1'),
    ref('1b', 's1', 'x2'),
    ref('2a', 's2', 'x1'),
    ref('2b', 's2', 'x3'),
    ref('3a', 's3', 'x2'),
    ref('3b', 's3', 'x3'),
  ];
  it('never repeats a topic across 20 seeds', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const section = composeSection(slots, pool, [], mulberry32(seed));
      expect(section).not.toBeNull();
      expect(section?.map((t) => t.slot)).toEqual(slots);
      expect(new Set(section?.map((t) => t.topic)).size).toBe(3);
    }
  });
  it('returns null when a slot is empty', () => {
    expect(
      composeSection(
        slots,
        pool.filter((t) => t.slot !== 's2'),
        [],
        () => 0,
      ),
    ).toBeNull();
  });
  it('still returns a section when topics are forced to repeat', () => {
    const same = slots.map((s) => ref(`${s}-1`, s, 'same'));
    expect(composeSection(slots, same, [], () => 0)).toHaveLength(3);
  });
  it('treats "free-time" and "Free time" as the same topic', () => {
    const s2 = [ref('b', 's2', 'Free time'), ref('c', 's2', 'sport')];
    for (const options of [s2, [...s2].reverse()]) {
      const pool = [ref('a', 's1', 'free-time'), ...options];
      const section = composeSection(['s1', 's2'], pool, [], () => 0);
      expect(section?.map((t) => t.id)).toEqual(['a', 'c']);
    }
  });
  it('fallback picks the least recent per slot (recentIds newest first)', () => {
    const same = [ref('1a', 's1', 'same'), ref('1b', 's1', 'same'), ref('2a', 's2', 'same')];
    const section = composeSection(['s1', 's2'], same, ['1a', '2a', '1b'], () => 0);
    expect(section?.map((t) => t.id)).toEqual(['1b', '2a']);
  });
  it('relaxes recency before topic repetition', () => {
    const section = composeSection(slots, pool, ['1a', '1b', '2a', '2b', '3a', '3b'], () => 0);
    expect(new Set(section?.map((t) => t.topic)).size).toBe(3);
  });
  it('keeps preferring the less recent task per slot when no slot has a fresh one', () => {
    const rot = [
      ref('1a', 's1', 't1'),
      ref('1b', 's1', 't2'),
      ref('2a', 's2', 't2'),
      ref('2b', 's2', 't3'),
      ref('3a', 's3', 't3'),
      ref('3b', 's3', 't1'),
    ];
    // the last section was 1a, 2a, 3a (newest first)
    const recent = ['1a', '2a', '3a', '1b', '2b', '3b'];
    for (let seed = 1; seed <= 10; seed++) {
      const section = composeSection(slots, rot, recent, mulberry32(seed));
      expect(section?.map((t) => t.id)).toEqual(['1b', '2b', '3b']);
    }
  });
  it('uses a fresh task where there is one and the least recent elsewhere', () => {
    const rot = [
      ref('1a', 's1', 't1'),
      ref('1b', 's1', 't2'),
      ref('2a', 's2', 't3'),
      ref('2b', 's2', 't4'),
      ref('3a', 's3', 't5'),
      ref('3b', 's3', 't6'),
    ];
    // s1 has a fresh task (1b); s2 and s3 only recent ones, 2b/3b less recent
    const recent = ['1a', '2a', '3a', '2b', '3b'];
    for (let seed = 1; seed <= 10; seed++) {
      const section = composeSection(slots, rot, recent, mulberry32(seed));
      expect(section?.map((t) => t.id)).toEqual(['1b', '2b', '3b']);
    }
  });
  it('prefers an all-fresh section even when a greedy pick would need a recent task', () => {
    const pool2 = [
      ref('1a', 's1', 'A'),
      ref('1b', 's1', 'B'),
      ref('2a', 's2', 'A'),
      ref('2b', 's2', 'C'),
    ];
    // only 2b is recent: 1b + 2a is the only entirely fresh combination
    for (let seed = 1; seed <= 20; seed++) {
      const section = composeSection(['s1', 's2'], pool2, ['2b'], mulberry32(seed));
      expect(section?.map((t) => t.id)).toEqual(['1b', '2a']);
    }
  });
});

describe('composeSection over full rounds', () => {
  const slots = ['s1', 's2', 's3'];
  const pool = slots.flatMap((s, si) =>
    Array.from({ length: 8 }, (_, i) => ref(`${s}-${i}`, s, `topic-${si}-${i}`)),
  );
  it('uses every task of each slot before repeating', () => {
    let recent: string[] = [];
    const seen = new Set<string>();
    for (let n = 0; n < 8; n++) {
      const section = composeSection(slots, pool, recent, () => 0.5);
      expect(section).not.toBeNull();
      const ids = (section ?? []).map((t) => t.id);
      ids.forEach((id) => seen.add(id));
      recent = [...ids, ...recent];
    }
    expect(seen.size).toBe(24);
  });
  it('after a full round, composeSection starts again from the least recent', () => {
    let recent: string[] = [];
    for (let n = 0; n < 8; n++) {
      const ids = (composeSection(slots, pool, recent, () => 0.5) ?? []).map((t) => t.id);
      recent = [...ids, ...recent];
    }
    const ninth = composeSection(slots, pool, recent, () => 0.5);
    for (const t of ninth ?? []) {
      const ofSlot = recent.filter((id) => pool.find((p) => p.id === id)?.slot === t.slot);
      expect(t.id).toBe(ofSlot[ofSlot.length - 1]);
    }
    expect(ninth).toHaveLength(3);
  });
});

describe('composeSection with B2 slots', () => {
  for (const activity of ['reading', 'listening'] as const) {
    it(`composeSection builds a B2 ${activity} section from the B2 slots`, () => {
      const slots = getExamSpec('B2').activities[activity].tasks.map((t) => t.id);
      expect(slots).toHaveLength(3);
      const pool = slots.flatMap((slot, s) =>
        [0, 1].map((n) => ref(`b2-${slot}-${n}`, slot, `topic${s + n}`)),
      );
      const section = composeSection(slots, pool, [], mulberry32(7));
      expect(section?.map((t) => t.slot)).toEqual(slots);
      expect(new Set(section?.map((t) => t.topic)).size).toBe(3);
    });
  }
});
