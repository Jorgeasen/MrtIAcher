import { describe, expect, it } from 'vitest';
import { fixtureFiles } from '../test/fixtures/content';
import { speakingFixture, speakingFixtureFiles } from '../test/fixtures/speaking';
import { writingFixture, writingFixtureFiles } from '../test/fixtures/writing';
import { createContentCatalog, defaultCatalog } from './contentCatalog';

const PRODUCTION = 'b1-writing-written-production-0001';
const COPRODUCTION = 'b1-writing-written-coproduction-mediation-0001';
const writingPath = (id: string) => `/content/b1/writing/${id}.json`;

describe('createContentCatalog (writing)', () => {
  const catalog = createContentCatalog({ ...fixtureFiles, ...writingFixtureFiles });

  it('lists writing refs by level, sorted by id', () => {
    expect(catalog.listRefs('B1', 'writing')).toEqual([
      {
        id: COPRODUCTION,
        slot: 'writing-2',
        type: 'written-coproduction-mediation',
        topic: 'local transport',
      },
      { id: PRODUCTION, slot: 'writing-1', type: 'written-production', topic: 'free time' },
    ]);
    expect(catalog.listRefs('B2', 'writing')).toEqual([]);
    expect(catalog.listRefs('B1', 'reading').map((r) => r.id)).not.toContain(PRODUCTION);
  });

  it('gets a writing task with getWriting, never with get', () => {
    const task = catalog.getWriting(COPRODUCTION);
    expect(task?.type).toBe('written-coproduction-mediation');
    expect(task?.type === 'written-coproduction-mediation' && task.infographic.title).toBe(
      'City buses',
    );
    expect(catalog.get(COPRODUCTION)).toBeUndefined();
    expect(catalog.getWriting('b1-reading-matching-0001')).toBeUndefined();
  });

  it('throws when a writing file says another activity', () => {
    const files = {
      [writingPath(PRODUCTION)]: { ...writingFixture(PRODUCTION), activity: 'reading' },
    };
    expect(() => createContentCatalog(files)).toThrow(/b1-writing-written-production-0001\.json/);
  });

  it('throws when a writing task sits in an objective folder', () => {
    const files = {
      [`/content/b1/reading/${PRODUCTION}.json`]: writingFixture(PRODUCTION),
    };
    expect(() => createContentCatalog(files)).toThrow(/reading/);
  });

  it('throws when the writing id does not match the file name', () => {
    const files = { [writingPath(PRODUCTION.replace('0001', '0009'))]: writingFixture(PRODUCTION) };
    expect(() => createContentCatalog(files)).toThrow(/id/);
  });
});

describe('createContentCatalog (speaking and oral mediation)', () => {
  const MONOLOGUE = 'b1-speaking-oral-monologue-0001';
  const DIALOGUE = 'b1-speaking-oral-dialogue-0001';
  const MEDIATION = 'b1-mediation-oral-mediation-0001';
  const catalog = createContentCatalog({
    ...fixtureFiles,
    ...writingFixtureFiles,
    ...speakingFixtureFiles,
  });

  it('lists speaking and mediation refs by level, sorted by id', () => {
    expect(catalog.listRefs('B1', 'speaking')).toEqual([
      { id: DIALOGUE, slot: 'speaking-2', type: 'oral-dialogue', topic: 'celebrations' },
      { id: MONOLOGUE, slot: 'speaking-1', type: 'oral-monologue', topic: 'free time' },
    ]);
    expect(catalog.listRefs('B1', 'mediation')).toEqual([
      { id: MEDIATION, slot: 'mediation-oral', type: 'oral-mediation', topic: 'sport' },
    ]);
    expect(catalog.listRefs('B2', 'speaking')).toEqual([]);
    expect(catalog.listRefs('B1', 'writing').map((r) => r.id)).not.toContain(MONOLOGUE);
  });

  it('gets an oral task with getSpeaking, never with get or getWriting', () => {
    const task = catalog.getSpeaking(MEDIATION);
    expect(task?.type === 'oral-mediation' && task.infographic.title).toBe('Town Swimming Pool');
    expect(catalog.getSpeaking(MONOLOGUE)?.type).toBe('oral-monologue');
    expect(catalog.get(MONOLOGUE)).toBeUndefined();
    expect(catalog.getWriting(MONOLOGUE)).toBeUndefined();
    expect(catalog.getSpeaking('b1-writing-written-production-0001')).toBeUndefined();
  });

  it('throws when an oral mediation sits in the speaking folder', () => {
    const files = { [`/content/b1/speaking/${MEDIATION}.json`]: speakingFixture(MEDIATION) };
    expect(() => createContentCatalog(files)).toThrow(/activity/);
  });

  it('throws naming the path when an oral task is invalid', () => {
    const task = speakingFixture(MONOLOGUE);
    task.questions = ['Only one?'];
    expect(() =>
      createContentCatalog({ [`/content/b1/speaking/${MONOLOGUE}.json`]: task }),
    ).toThrow(/b1-speaking-oral-monologue-0001\.json: questions/);
  });
});

function entry(suffix: string): [string, unknown] {
  const found = Object.entries(fixtureFiles).find(([p]) => p.endsWith(suffix));
  if (!found) throw new Error(`no fixture ${suffix}`);
  return found;
}

describe('createContentCatalog', () => {
  it('is empty without files', () => {
    const catalog = createContentCatalog({});
    expect(catalog.listRefs('B1', 'reading')).toEqual([]);
    expect(catalog.get('b1-reading-matching-0001')).toBeUndefined();
  });

  it('lists refs by level and activity, sorted by id', () => {
    const catalog = createContentCatalog(fixtureFiles);
    expect(
      catalog.listRefs('B1', 'reading').map(({ id, slot, type }) => ({ id, slot, type })),
    ).toEqual([
      { id: 'b1-reading-gapped-text-0001', slot: 'reading-2', type: 'gapped-text' },
      { id: 'b1-reading-matching-0001', slot: 'reading-1', type: 'matching' },
      { id: 'b1-reading-multiple-choice-0001', slot: 'reading-3', type: 'multiple-choice' },
    ]);
    expect(catalog.listRefs('B1', 'reading')[0]!.topic).toEqual(expect.any(String));
    expect(catalog.listRefs('B1', 'listening').map((r) => r.id)).toEqual([
      'b1-listening-matching-0002',
      'b1-listening-matching-0003',
      'b1-listening-sentence-completion-0001',
    ]);
    expect(catalog.listRefs('B2', 'reading')).toEqual([]);
  });

  it('gets a task by id', () => {
    const catalog = createContentCatalog(fixtureFiles);
    expect(catalog.get('b1-reading-matching-0001')?.type).toBe('matching');
    expect(catalog.get('nope-0001')).toBeUndefined();
  });

  it('throws naming the path when a file is invalid', () => {
    const files = {
      ...fixtureFiles,
      '/content/b1/reading/b1-reading-matching-0001.json': { id: 'x' },
    };
    expect(() => createContentCatalog(files)).toThrow(
      /\/content\/b1\/reading\/b1-reading-matching-0001\.json/,
    );
  });

  it('throws when the id does not match the file name', () => {
    const [path, data] = entry('b1-reading-matching-0001.json');
    expect(() => createContentCatalog({ [path.replace('0001', '0009')]: data })).toThrow(/id/);
  });

  it('throws when level or activity do not match the path', () => {
    const [path, data] = entry('b1-reading-matching-0001.json');
    expect(() => createContentCatalog({ [path.replace('/b1/', '/b2/')]: data })).toThrow(/level/);
    expect(() =>
      createContentCatalog({ [path.replace('/reading/', '/listening/')]: data }),
    ).toThrow(/activity/);
  });

  it('throws on a path outside the content layout', () => {
    const [, data] = entry('b1-reading-matching-0001.json');
    expect(() =>
      createContentCatalog({ '/content/b1/b1-reading-matching-0001.json': data }),
    ).toThrow(/path/);
  });
});

describe('defaultCatalog', () => {
  it('builds without errors from the bundled content', () => {
    expect(Array.isArray(defaultCatalog.listRefs('B1', 'reading'))).toBe(true);
  });
});
