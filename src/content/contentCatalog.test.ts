import { describe, expect, it } from 'vitest';
import { fixtureFiles } from '../test/fixtures/content';
import { createContentCatalog, defaultCatalog } from './contentCatalog';

function entry(suffix: string): [string, unknown] {
  const found = Object.entries(fixtureFiles).find(([p]) => p.endsWith(suffix));
  if (!found) throw new Error(`no fixture ${suffix}`);
  return found;
}

describe('createContentCatalog', () => {
  it('is empty without files', () => {
    const catalog = createContentCatalog({});
    expect(catalog.listRefs('B1', 'reading')).toEqual([]);
    expect(catalog.get('matching-0001')).toBeUndefined();
  });

  it('lists refs by level and activity, sorted by id', () => {
    const catalog = createContentCatalog(fixtureFiles);
    expect(
      catalog.listRefs('B1', 'reading').map(({ id, slot, type }) => ({ id, slot, type })),
    ).toEqual([
      { id: 'gapped-text-0001', slot: 'reading-2', type: 'gapped-text' },
      { id: 'matching-0001', slot: 'reading-1', type: 'matching' },
      { id: 'multiple-choice-0001', slot: 'reading-3', type: 'multiple-choice' },
    ]);
    expect(catalog.listRefs('B1', 'reading')[0]!.topic).toEqual(expect.any(String));
    expect(catalog.listRefs('B1', 'listening').map((r) => r.id)).toEqual([
      'matching-0002',
      'matching-0003',
      'sentence-completion-0001',
    ]);
    expect(catalog.listRefs('B2', 'reading')).toEqual([]);
  });

  it('gets a task by id', () => {
    const catalog = createContentCatalog(fixtureFiles);
    expect(catalog.get('matching-0001')?.type).toBe('matching');
    expect(catalog.get('nope-0001')).toBeUndefined();
  });

  it('throws naming the path when a file is invalid', () => {
    const files = { ...fixtureFiles, '/content/b1/reading/matching-0001.json': { id: 'x' } };
    expect(() => createContentCatalog(files)).toThrow(
      /\/content\/b1\/reading\/matching-0001\.json/,
    );
  });

  it('throws when the id does not match the file name', () => {
    const [path, data] = entry('matching-0001.json');
    expect(() => createContentCatalog({ [path.replace('0001', '0009')]: data })).toThrow(/id/);
  });

  it('throws when level or activity do not match the path', () => {
    const [path, data] = entry('matching-0001.json');
    expect(() => createContentCatalog({ [path.replace('/b1/', '/b2/')]: data })).toThrow(/level/);
    expect(() =>
      createContentCatalog({ [path.replace('/reading/', '/listening/')]: data }),
    ).toThrow(/activity/);
  });

  it('throws on a path outside the content layout', () => {
    const [, data] = entry('matching-0001.json');
    expect(() => createContentCatalog({ '/content/b1/matching-0001.json': data })).toThrow(/path/);
  });

  it('throws on duplicate ids', () => {
    const [path, data] = entry('matching-0001.json');
    const other = path.replace('/b1/', '/b2/');
    const copy = { ...(data as Record<string, unknown>), level: 'B2' };
    expect(() => createContentCatalog({ [path]: data, [other]: copy })).toThrow(/duplicate/);
  });
});

describe('defaultCatalog', () => {
  it('builds without errors from the bundled content', () => {
    expect(Array.isArray(defaultCatalog.listRefs('B1', 'reading'))).toBe(true);
  });
});
