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

describe('validateContent (writing and rubrics)', () => {
  const PRODUCTION = 'b1/writing/b1-writing-written-production-0001.json';
  const COPRODUCTION = 'b1/writing/b1-writing-written-coproduction-mediation-0001.json';
  const WRITING_CRITERIA = [
    'task-fulfilment',
    'organisation',
    'range',
    'accuracy',
    'mediation-task',
    'mediation-strategies',
  ];
  const HARD = Array(8)
    .fill(
      'Epistemological ramifications necessitate reconceptualisation notwithstanding heterogeneity',
    )
    .join(' ');

  const rubric = (criteria: string[] = WRITING_CRITERIA) => ({
    level: 'B1',
    criteria: Object.fromEntries(
      criteria.map((id) => [
        id,
        {
          anchors: Object.fromEntries(
            ['10', '8', '6.5', '5', '2.5', '0'].map((band) => [band, `Band ${band}.`]),
          ),
        },
      ]),
    ),
  });

  beforeEach(() => {
    cpSync(join(repo, 'src', 'test', 'fixtures', 'writing', 'b1'), join(contentDir, 'b1'), {
      recursive: true,
    });
    write('rubrics/b1.json', rubric());
  });

  const errors = () => run().errors.join('\n');

  it('accepts writing tasks and a complete rubric', () => {
    const result = run();
    expect(result.errors).toEqual([]);
    expect(result.taskFiles).toBe(8);
    expect(result.rubrics).toBe(1);
  });

  it('rejects writing content of a level without rubric', () => {
    rmSync(join(contentDir, 'rubrics'), { recursive: true });
    expect(errors()).toMatch(/b1\/writing: rubric — .*content\/rubrics\/b1\.json/);
  });

  it('accepts a level without writing content and without rubric', () => {
    rmSync(join(contentDir, 'rubrics'), { recursive: true });
    rmSync(join(contentDir, 'b1', 'writing'), { recursive: true });
    expect(run().errors).toEqual([]);
  });

  it('rejects a rubric that lacks a criterion graded in a writing slot', () => {
    write('rubrics/b1.json', rubric(WRITING_CRITERIA.filter((c) => c !== 'mediation-task')));
    expect(errors()).toMatch(/rubrics\/b1\.json: criteria — missing 'mediation-task'.*writing-2/);
  });

  it('rejects an invalid rubric naming the file', () => {
    const data = rubric();
    delete data.criteria.accuracy.anchors['6.5'];
    write('rubrics/b1.json', data);
    expect(errors()).toMatch(/rubrics\/b1\.json: criteria\.accuracy\.anchors\.6\.5 — /);
  });

  it('rejects a rubric whose file name does not match its level', () => {
    write('rubrics/b2.json', rubric());
    expect(errors()).toMatch(/rubrics\/b2\.json: level — /);
  });

  it('rejects a writing task that breaks its schema', () => {
    const task = read(PRODUCTION);
    task.points = ['One.', 'Two.'];
    write(PRODUCTION, task);
    expect(errors()).toMatch(/b1\/writing\/b1-writing-written-production-0001\.json: points/);
  });

  it('rejects a writing JSON whose activity is not writing', () => {
    write(PRODUCTION, { ...read(PRODUCTION), activity: 'reading' });
    expect(errors()).toMatch(/written-production-0001\.json: activity/);
  });

  it('rejects a writing task whose slot does not match the exam spec', () => {
    write(PRODUCTION, { ...read(PRODUCTION), slot: 'writing-2' });
    expect(errors()).toMatch(/written-production-0001\.json: type — slot 'writing-2'/);
  });

  it('rejects a writing id already used by another file', () => {
    write('b1/writing/b1-writing-written-production-0002.json', { ...read(PRODUCTION) });
    expect(errors()).toMatch(/production-0002\.json: id — /);
  });

  it.each([
    ['instructions', (t: Record<string, unknown>) => (t.instructions = HARD)],
    ['points', (t: Record<string, unknown>) => ((t.points as string[])[1] = HARD)],
    ['input.body', (t: Record<string, unknown>) => ((t.input as { body: string }).body = HARD)],
    [
      'infographic title',
      (t: Record<string, unknown>) => ((t.infographic as { title: string }).title = HARD),
    ],
    [
      'infographic heading',
      (t: Record<string, unknown>) =>
        ((t.infographic as { sections: { heading: string }[] }).sections[0].heading = HARD),
    ],
    [
      'infographic source',
      (t: Record<string, unknown>) => ((t.infographic as { source: string }).source = HARD),
    ],
    [
      'infographic fact',
      (t: Record<string, unknown>) =>
        ((t.infographic as { sections: { facts: string[] }[] }).sections[1].facts[0] = HARD),
    ],
  ])('runs the level check on the %s', (_field, mutate) => {
    const task = read(COPRODUCTION);
    mutate(task);
    write(COPRODUCTION, task);
    expect(errors()).toMatch(/coproduction-mediation-0001\.json: level — text too hard for B1/);
  });
});
