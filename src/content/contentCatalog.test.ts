import { describe, expect, it } from 'vitest';
import { B2_READING_MATCHING_ID, b2FixtureFiles } from '../test/fixtures/b2';
import { fixtureFiles } from '../test/fixtures/content';
import { speakingFixture, speakingFixtureFiles } from '../test/fixtures/speaking';
import { writingFixture, writingFixtureFiles } from '../test/fixtures/writing';
import {
  createContentCatalog,
  createLazyContentCatalog,
  defaultCatalog,
  type TaskIndexEntry,
} from './contentCatalog';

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

  it('loads a writing task with loadWriting, never with loadObjective', async () => {
    const task = await catalog.loadWriting(COPRODUCTION);
    expect(task?.type).toBe('written-coproduction-mediation');
    expect(task?.type === 'written-coproduction-mediation' && task.infographic.title).toBe(
      'City buses',
    );
    expect(await catalog.loadObjective(COPRODUCTION)).toBeUndefined();
    expect(await catalog.loadWriting('b1-reading-matching-0001')).toBeUndefined();
  });

  it('rejects when a writing file says another activity', async () => {
    const files = {
      [writingPath(PRODUCTION)]: { ...writingFixture(PRODUCTION), activity: 'reading' },
    };
    await expect(createContentCatalog(files).load(PRODUCTION)).rejects.toThrow(
      /b1-writing-written-production-0001\.json/,
    );
  });

  it('rejects when a writing task sits in an objective folder', async () => {
    const files = { [`/content/b1/reading/${PRODUCTION}.json`]: writingFixture(PRODUCTION) };
    await expect(createContentCatalog(files).load(PRODUCTION)).rejects.toThrow(/reading/);
  });

  it('rejects when the writing id does not match the file name', async () => {
    const id = PRODUCTION.replace('0001', '0009');
    const files = { [writingPath(id)]: writingFixture(PRODUCTION) };
    await expect(createContentCatalog(files).load(id)).rejects.toThrow(/id/);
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

  it('loads an oral task with loadSpeaking, never with loadObjective or loadWriting', async () => {
    const task = await catalog.loadSpeaking(MEDIATION);
    expect(task?.type === 'oral-mediation' && task.infographic.title).toBe('Town Swimming Pool');
    expect((await catalog.loadSpeaking(MONOLOGUE))?.type).toBe('oral-monologue');
    expect(await catalog.loadObjective(MONOLOGUE)).toBeUndefined();
    expect(await catalog.loadWriting(MONOLOGUE)).toBeUndefined();
    expect(await catalog.loadSpeaking('b1-writing-written-production-0001')).toBeUndefined();
  });

  it('rejects when an oral mediation sits in the speaking folder', async () => {
    const files = { [`/content/b1/speaking/${MEDIATION}.json`]: speakingFixture(MEDIATION) };
    await expect(createContentCatalog(files).load(MEDIATION)).rejects.toThrow(/activity/);
  });

  it('rejects naming the path when an oral task is invalid', async () => {
    const task = speakingFixture(MONOLOGUE);
    task.questions = ['Only one?'];
    const invalid = createContentCatalog({ [`/content/b1/speaking/${MONOLOGUE}.json`]: task });
    await expect(invalid.load(MONOLOGUE)).rejects.toThrow(
      /b1-speaking-oral-monologue-0001\.json: questions/,
    );
  });
});

function entry(suffix: string): [string, unknown] {
  const found = Object.entries(fixtureFiles).find(([p]) => p.endsWith(suffix));
  if (!found) throw new Error(`no fixture ${suffix}`);
  return found;
}

describe('createContentCatalog', () => {
  it('is empty without files', async () => {
    const catalog = createContentCatalog({});
    expect(catalog.listRefs('B1', 'reading')).toEqual([]);
    expect(await catalog.load('b1-reading-matching-0001')).toBeUndefined();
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

  it('loads a task by id', async () => {
    const catalog = createContentCatalog(fixtureFiles);
    expect((await catalog.loadObjective('b1-reading-matching-0001'))?.type).toBe('matching');
    expect(await catalog.load('nope-0001')).toBeUndefined();
  });

  it('knows the title, level and activity of a task without loading it', () => {
    const catalog = createContentCatalog(fixtureFiles);
    expect(catalog.findRef('b1-reading-matching-0001')).toMatchObject({
      level: 'B1',
      activity: 'reading',
      slot: 'reading-1',
      type: 'matching',
      title: expect.any(String) as string,
    });
    expect(catalog.peek('b1-reading-matching-0001')).toBeUndefined();
    expect(catalog.findRef('nope-0001')).toBeUndefined();
  });

  it('rejects when the id does not match the file name', async () => {
    const [path, data] = entry('b1-reading-matching-0001.json');
    const catalog = createContentCatalog({ [path.replace('0001', '0009')]: data });
    await expect(catalog.load('b1-reading-matching-0009')).rejects.toThrow(/id/);
  });

  it('rejects when level or activity do not match the path', async () => {
    const [path, data] = entry('b1-reading-matching-0001.json');
    const id = 'b1-reading-matching-0001';
    await expect(
      createContentCatalog({ [path.replace('/b1/', '/b2/')]: data }).load(id),
    ).rejects.toThrow(/level/);
    await expect(
      createContentCatalog({ [path.replace('/reading/', '/listening/')]: data }).load(id),
    ).rejects.toThrow(/activity/);
  });

  it('throws on a path outside the content layout', () => {
    const [, data] = entry('b1-reading-matching-0001.json');
    expect(() =>
      createContentCatalog({ '/content/b1/b1-reading-matching-0001.json': data }),
    ).toThrow(/path/);
  });
});

describe('lazy loading', () => {
  const ID = 'b1-reading-matching-0001';
  const [PATH, DATA] = entry(`${ID}.json`);
  const index: TaskIndexEntry[] = [
    {
      id: ID,
      level: 'B1',
      activity: 'reading',
      slot: 'reading-1',
      type: 'matching',
      topic: 'shops',
      title: 'Shops',
    },
  ];
  const counting = (data: unknown) => {
    const calls: string[] = [];
    const loaders = {
      [PATH]: () => {
        calls.push(PATH);
        return Promise.resolve(data);
      },
    };
    return { calls, catalog: createLazyContentCatalog({ index, loaders }) };
  };

  it('listRefs works without loading any task body', () => {
    const { calls, catalog } = counting(DATA);
    expect(catalog.listRefs('B1', 'reading').map((r) => r.id)).toEqual([ID]);
    expect(catalog.findRef(ID)?.title).toBe('Shops');
    expect(calls).toEqual([]);
  });

  it('load validates and caches', async () => {
    const { calls, catalog } = counting(DATA);
    const [first, second] = await Promise.all([catalog.load(ID), catalog.load(ID)]);
    expect(second).toBe(first);
    expect(await catalog.load(ID)).toBe(first);
    expect(calls).toHaveLength(1);
    expect(catalog.peek(ID)).toBe(first);

    const invalid = counting({ id: 'x' });
    await expect(invalid.catalog.load(ID)).rejects.toThrow(
      /\/content\/b1\/reading\/b1-reading-matching-0001\.json/,
    );
    // A failed load is not cached: a retry asks the loader again.
    await expect(invalid.catalog.load(ID)).rejects.toThrow();
    expect(invalid.calls).toHaveLength(2);
  });

  it('load returns tasks of any level', async () => {
    const catalog = createContentCatalog({ ...fixtureFiles, ...b2FixtureFiles });
    expect((await catalog.loadObjective(B2_READING_MATCHING_ID))?.level).toBe('B2');
    expect((await catalog.loadObjective(ID))?.level).toBe('B1');
  });

  it('rejects when the loader fails (offline, missing chunk)', async () => {
    const catalog = createLazyContentCatalog({
      index,
      loaders: { [PATH]: () => Promise.reject(new Error('Failed to fetch')) },
    });
    await expect(catalog.load(ID)).rejects.toThrow(/Failed to fetch/);
  });
});

describe('defaultCatalog', () => {
  it('lists the bundled content from the index', () => {
    expect(defaultCatalog.listRefs('B1', 'reading').length).toBeGreaterThan(0);
  });

  it('loads and validates every bundled task on demand', async () => {
    for (const activity of ['reading', 'listening', 'writing', 'speaking', 'mediation'] as const) {
      for (const ref of defaultCatalog.listRefs('B1', activity)) {
        expect((await defaultCatalog.load(ref.id))?.id).toBe(ref.id);
      }
    }
  });
});
