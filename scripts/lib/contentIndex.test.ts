import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { deckFixture } from '../../src/test/fixtures/vocabulary/decks.ts';
import { buildContentIndex } from './contentIndex.ts';

const repoContent = join(import.meta.dirname, '..', '..', 'content');
let tmp: string | undefined;
afterEach(() => {
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  tmp = undefined;
});

describe('buildContentIndex', () => {
  it('indexes every task and deck of the repo, without their bodies', () => {
    const index = buildContentIndex(repoContent);
    const reading = readdirSync(join(repoContent, 'b1', 'reading'));
    expect(index.tasks.filter((t) => t.activity === 'reading' && t.level === 'B1')).toHaveLength(
      reading.length,
    );
    expect(Object.keys(index.tasks[0]).sort()).toEqual(
      ['activity', 'id', 'level', 'slot', 'title', 'topic', 'type'].sort(),
    );
    expect(index.decks.length).toBeGreaterThan(0);
    expect(index.decks.every((d) => d.wordCount > 0)).toBe(true);
    // Exam specs, rubrics and connectors are not tasks.
    expect(index.tasks.some((t) => t.id === 'b1')).toBe(false);
  });

  it('counts the words of a deck and names a file with a missing field', () => {
    tmp = mkdtempSync(join(tmpdir(), 'mrtiacher-index-'));
    mkdirSync(join(tmp, 'b1', 'vocabulary'), { recursive: true });
    mkdirSync(join(tmp, 'b1', 'reading'), { recursive: true });
    const deck = deckFixture();
    writeFileSync(join(tmp, 'b1', 'vocabulary', `${deck.id}.json`), JSON.stringify(deck));
    expect(buildContentIndex(tmp).decks).toEqual([
      { id: deck.id, level: 'B1', topic: deck.topic, title: deck.title, wordCount: 2 },
    ]);
    writeFileSync(join(tmp, 'b1', 'reading', 'b1-reading-matching-0001.json'), '{"id":"x"}');
    expect(() => buildContentIndex(tmp!)).toThrow(/b1-reading-matching-0001\.json: level/);
  });
});

describe('buildContentIndex validation', () => {
  it('fails naming the file when an entry does not fit the app schema', () => {
    tmp = mkdtempSync(join(tmpdir(), 'mrtiacher-index-'));
    mkdirSync(join(tmp, 'b1', 'reading'), { recursive: true });
    const bad = {
      id: 'b1-reading-matching-0001',
      level: 'B1',
      activity: 'reading',
      slot: 'reading-1',
      type: 'crossword',
      topic: 't',
      title: 'T',
    };
    writeFileSync(join(tmp, 'b1', 'reading', `${bad.id}.json`), JSON.stringify(bad));
    expect(() => buildContentIndex(tmp!)).toThrow(/b1-reading-matching-0001\.json: type/);
    writeFileSync(
      join(tmp, 'b1', 'reading', `${bad.id}.json`),
      JSON.stringify({ ...bad, type: 'matching', level: 'C1' }),
    );
    expect(() => buildContentIndex(tmp!)).toThrow(/b1-reading-matching-0001\.json: level/);
  });
});
