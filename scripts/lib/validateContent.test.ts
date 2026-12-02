import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { taskContentSchema } from '../../src/content/taskContent.ts';
import { levelText, validateContent } from './validateContent.ts';

const repo = join(import.meta.dirname, '..', '..');
const fixtures = join(repo, 'src', 'test', 'fixtures', 'content');

let tmp: string;
let contentDir: string;
let publicDir: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'mrtiacher-validate-'));
  contentDir = join(tmp, 'content');
  publicDir = join(tmp, 'public');
  cpSync(join(fixtures, 'b1'), join(contentDir, 'b1'), { recursive: true });
  cpSync(join(fixtures, 'public'), publicDir, { recursive: true });
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const run = () => validateContent({ contentDir, publicDir });
const read = (rel: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(contentDir, rel), 'utf8')) as Record<string, unknown>;
const write = (rel: string, data: unknown) => {
  mkdirSync(join(contentDir, rel, '..'), { recursive: true });
  writeFileSync(join(contentDir, rel), JSON.stringify(data));
};

describe('validateContent', () => {
  it('accepts the fixture content', () => {
    const result = run();
    expect(result.errors).toEqual([]);
    expect(result.taskFiles).toBe(6);
  });

  it('rejects a task id that is already used by another file, naming both files', () => {
    const original = read('b1/reading/b1-reading-matching-0001.json');
    // right id, wrong folder: the id is also used by b1/reading/b1-reading-matching-0001.json
    write('b1/listening/b1-reading-matching-0001.json', original);
    const errors = run().errors.join('\n');
    expect(errors).toMatch(
      /b1\/listening\/b1-reading-matching-0001\.json: id — duplicate id 'b1-reading-matching-0001' \(also in b1\/reading\/b1-reading-matching-0001\.json\)/,
    );
  });

  it('rejects a matching task whose keys follow the option order (guessable pattern)', () => {
    const rel = 'b1/reading/b1-reading-matching-0001.json';
    const task = read(rel) as { items: { answer: string }[] };
    // A, B, D, E, G, H: not consecutive, but still strictly ascending
    ['A', 'B', 'D', 'E', 'G', 'H'].forEach((key, i) => (task.items[i].answer = key));
    write(rel, task);
    expect(run().errors.join('\n')).toMatch(
      /b1\/reading\/b1-reading-matching-0001\.json: items — keys of 'b1-reading-matching-0001' are in option order/,
    );
  });

  it('accepts matching keys that are not in option order', () => {
    const rel = 'b1/reading/b1-reading-matching-0001.json';
    const task = read(rel) as { items: { answer: string }[] };
    ['A', 'B', 'C', 'D', 'F', 'E'].forEach((key, i) => (task.items[i].answer = key));
    write(rel, task);
    expect(run().errors.join('\n')).not.toMatch(/option order/);
  });
});

describe('levelText', () => {
  const load = (rel: string) => taskContentSchema.parse(read(rel));

  it('adds multiple-choice prompts and options to the stimulus', () => {
    const task = load('b1/reading/b1-reading-multiple-choice-0001.json');
    const text = levelText(task);
    if (task.type !== 'multiple-choice') throw new Error('fixture type');
    expect(text).toContain(task.items[0].prompt);
    expect(text).toContain(task.items[0].options[1].text);
  });

  it('adds matching options and prompts', () => {
    const task = load('b1/listening/b1-listening-matching-0002.json');
    const text = levelText(task);
    if (task.type !== 'matching') throw new Error('fixture type');
    expect(text).toContain(task.options[0].text);
    expect(text).toContain(task.items[0].prompt);
    expect(text).toContain(task.stimulus?.kind === 'audio' ? task.stimulus.script[0].text : '?');
  });

  it('adds sentence-completion prompts to the script, one sentence each', () => {
    const task = load('b1/listening/b1-listening-sentence-completion-0001.json');
    if (task.type !== 'sentence-completion') throw new Error('fixture type');
    expect(levelText(task)).toContain(task.items[2].prompt);
  });
});

it('flags a hard word in a multiple-choice option', () => {
  const task = read('b1/reading/b1-reading-multiple-choice-0001.json');
  const items = task.items as { options: { text: string }[] }[];
  items[0].options[0].text = Array(8)
    .fill(
      'Epistemological ramifications necessitate reconceptualisation notwithstanding heterogeneity',
    )
    .join(' ');
  write('b1/reading/b1-reading-multiple-choice-0001.json', task);
  expect(run().errors.join('\n')).toMatch(/multiple-choice-0001\.json: level — text too hard/);
});

it('passes a task allowedWords list to the level check', () => {
  const task = read('b1/reading/b1-reading-multiple-choice-0001.json');
  const items = task.items as { options: { text: string }[] }[];
  items[0].options[0].text = Array(8).fill('Zeppelin dirigible zeppelin dirigible').join(' ');
  write('b1/reading/b1-reading-multiple-choice-0001.json', task);
  expect(run().errors.join('\n')).toMatch(/level — text too hard/);
  task.allowedWords = ['zeppelin', 'dirigible'];
  write('b1/reading/b1-reading-multiple-choice-0001.json', task);
  expect(run().errors.join('\n')).not.toMatch(/level — text too hard/);
});
