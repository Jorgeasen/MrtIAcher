import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { validateContent } from './validateContent.ts';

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
});
