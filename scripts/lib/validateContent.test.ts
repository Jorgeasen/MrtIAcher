import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DeckWord, VocabularyDeck } from '../../src/content/vocabularyDeck.ts';
import { deckFixture, wordAt } from '../../src/test/fixtures/vocabulary/decks.ts';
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
    written: Object.fromEntries(
      criteria.map((id) => [
        id,
        {
          anchors: Object.fromEntries(
            ['10', '8', '6.5', '4', '1', '0'].map((band) => [band, `Band ${band}.`]),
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
    expect(errors()).toMatch(/rubrics\/b1\.json: written — missing 'mediation-task'.*writing-2/);
  });

  it('rejects an invalid rubric naming the file', () => {
    const data = rubric();
    delete data.written.accuracy.anchors['6.5'];
    write('rubrics/b1.json', data);
    expect(errors()).toMatch(/rubrics\/b1\.json: written\.accuracy\.anchors\.6\.5 — /);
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

describe('validateContent (speaking, oral mediation and connectors)', () => {
  const MONOLOGUE = 'b1/speaking/b1-speaking-oral-monologue-0001.json';
  const DIALOGUE = 'b1/speaking/b1-speaking-oral-dialogue-0001.json';
  const MEDIATION = 'b1/mediation/b1-mediation-oral-mediation-0001.json';
  const WRITTEN = [
    'task-fulfilment',
    'organisation',
    'range',
    'accuracy',
    'mediation-task',
    'mediation-strategies',
  ];
  const ORAL: Record<string, string[]> = {
    'oral-monologue': [
      'task-fulfilment',
      'organisation',
      'phonological-control',
      'range',
      'accuracy',
    ],
    'oral-dialogue': [
      'task-fulfilment',
      'interaction',
      'phonological-control',
      'range',
      'accuracy',
    ],
    'oral-mediation': ['mediation-task', 'mediation-strategies'],
  };
  const HARD = Array(8)
    .fill(
      'Epistemological ramifications necessitate reconceptualisation notwithstanding heterogeneity',
    )
    .join(' ');
  const criteria = (ids: string[]) =>
    Object.fromEntries(
      ids.map((id) => [
        id,
        {
          anchors: Object.fromEntries(
            ['10', '8', '6.5', '4', '1', '0'].map((band) => [band, `Band ${band}.`]),
          ),
        },
      ]),
    );
  const rubric = (oral: Record<string, string[]> | null = ORAL) => ({
    level: 'B1',
    written: criteria(WRITTEN),
    ...(oral
      ? {
          oral: Object.fromEntries(
            Object.entries(oral).map(([type, ids]) => [type, criteria(ids)]),
          ),
        }
      : {}),
  });

  beforeEach(() => {
    cpSync(join(repo, 'src', 'test', 'fixtures', 'speaking', 'b1'), join(contentDir, 'b1'), {
      recursive: true,
    });
    write('rubrics/b1.json', rubric());
  });

  const errors = () => run().errors.join('\n');

  it('accepts oral tasks with a complete oral rubric', () => {
    const result = run();
    expect(result.errors).toEqual([]);
    expect(result.taskFiles).toBe(9);
  });

  it('rejects oral content of a level without rubric', () => {
    rmSync(join(contentDir, 'rubrics'), { recursive: true });
    expect(errors()).toMatch(/b1\/speaking: rubric — .*content\/rubrics\/b1\.json/);
    expect(errors()).toMatch(/b1\/mediation: rubric — .*content\/rubrics\/b1\.json/);
  });

  it('rejects a rubric without the oral block when there is oral content', () => {
    write('rubrics/b1.json', rubric(null));
    expect(errors()).toMatch(/rubrics\/b1\.json: oral — missing 'oral-monologue'/);
    expect(errors()).toMatch(/rubrics\/b1\.json: oral — missing 'oral-dialogue'/);
    expect(errors()).toMatch(/rubrics\/b1\.json: oral — missing 'oral-mediation'/);
  });

  it('only requires the oral types that have content', () => {
    rmSync(join(contentDir, 'b1', 'mediation'), { recursive: true });
    const { 'oral-mediation': _mediation, ...rest } = ORAL;
    void _mediation;
    write('rubrics/b1.json', rubric(rest));
    expect(run().errors).toEqual([]);
  });

  it('accepts a written-only rubric when there is no oral content', () => {
    rmSync(join(contentDir, 'b1', 'speaking'), { recursive: true });
    rmSync(join(contentDir, 'b1', 'mediation'), { recursive: true });
    write('rubrics/b1.json', rubric(null));
    expect(run().errors).toEqual([]);
  });

  it('rejects an oral rubric that lacks a criterion graded in the slot', () => {
    write(
      'rubrics/b1.json',
      rubric({
        ...ORAL,
        'oral-dialogue': ORAL['oral-dialogue'].filter((c) => c !== 'interaction'),
      }),
    );
    expect(errors()).toMatch(
      /rubrics\/b1\.json: oral\.oral-dialogue — missing 'interaction'.*speaking-2/,
    );
  });

  it('rejects an oral task that breaks its schema, naming the file', () => {
    const task = read(MONOLOGUE);
    task.questions = ['One?', 'Two?'];
    write(MONOLOGUE, task);
    expect(errors()).toMatch(/b1\/speaking\/b1-speaking-oral-monologue-0001\.json: questions/);
  });

  it('rejects an oral task in the folder of another activity', () => {
    write('b1/speaking/b1-mediation-oral-mediation-0001.json', read(MEDIATION));
    rmSync(join(contentDir, MEDIATION));
    expect(errors()).toMatch(/oral-mediation-0001\.json: activity — /);
  });

  it('rejects an id that does not match the file name', () => {
    write('b1/speaking/b1-speaking-oral-monologue-0002.json', read(MONOLOGUE));
    expect(errors()).toMatch(/oral-monologue-0002\.json: id — /);
  });

  it('rejects an id already used by another file', () => {
    write('b1/speaking/b1-speaking-oral-monologue-0002.json', {
      ...read(MONOLOGUE),
      id: 'b1-speaking-oral-monologue-0002',
    });
    write('b1/speaking/zz-copy.json', {
      ...read(MONOLOGUE),
      id: 'b1-speaking-oral-monologue-0002',
    });
    expect(errors()).toMatch(/zz-copy\.json: id — duplicate id 'b1-speaking-oral-monologue-0002'/);
  });

  it('rejects an oral task whose slot has another type in the exam spec', () => {
    const specsDir = join(tmp, 'exam-specs');
    cpSync(join(repo, 'content', 'exam-specs'), specsDir, { recursive: true });
    const b1 = JSON.parse(readFileSync(join(specsDir, 'b1.json'), 'utf8')) as {
      activities: { speaking: { tasks: { id: string; type: string }[] } };
    };
    b1.activities.speaking.tasks[0].type = 'oral-dialogue';
    writeFileSync(join(specsDir, 'b1.json'), JSON.stringify(b1));
    const result = validateContent({ contentDir, publicDir, specsDir });
    expect(result.errors.join('\n')).toMatch(/oral-monologue-0001\.json: type — slot 'speaking-1'/);
  });

  type Mutate = (t: Record<string, unknown>) => void;
  const infographic = (t: Record<string, unknown>) =>
    t.infographic as {
      title: string;
      source: string;
      sections: { heading: string; facts: string[] }[];
    };

  it.each<[string, string, Mutate]>([
    ['instructions', MONOLOGUE, (t) => (t.instructions = HARD)],
    ['questions', MONOLOGUE, (t) => ((t.questions as string[])[2] = HARD)],
    ['situation', DIALOGUE, (t) => (t.situation = HARD)],
    ['roles.candidateA', DIALOGUE, (t) => ((t.roles as { candidateA: string }).candidateA = HARD)],
    ['goals', DIALOGUE, (t) => ((t.goals as string[])[1] = HARD)],
    ['recipient', MEDIATION, (t) => (t.recipient = HARD)],
    ['mediation situation', MEDIATION, (t) => (t.situation = HARD)],
    ['infographic title', MEDIATION, (t) => (infographic(t).title = HARD)],
    ['infographic source', MEDIATION, (t) => (infographic(t).source = HARD)],
    ['infographic heading', MEDIATION, (t) => (infographic(t).sections[0].heading = HARD)],
    ['infographic fact', MEDIATION, (t) => (infographic(t).sections[1].facts[0] = HARD)],
    ['mediationFocus', MEDIATION, (t) => (t.mediationFocus = HARD)],
  ])('runs the level check on the %s', (_field, file, mutate) => {
    const task = read(file);
    mutate(task);
    write(file, task);
    expect(errors()).toMatch(/0001\.json: level — text too hard for B1/);
  });

  it.each<[string, string, Mutate]>([
    ['roles.candidateB', DIALOGUE, (t) => ((t.roles as { candidateB: string }).candidateB = HARD)],
    ['mediationKey', MEDIATION, (t) => (t.mediationKey = HARD)],
  ])('does not run the level check on the %s, which only Claude reads', (_field, file, mutate) => {
    const task = read(file);
    mutate(task);
    write(file, task);
    expect(run().errors).toEqual([]);
  });

  it('accepts a valid connectors file', () => {
    write('connectors/b1.json', { level: 'B1', connectors: ['and', 'but', 'first of all'] });
    const result = run();
    expect(result.errors).toEqual([]);
    expect(result.connectors).toBe(1);
  });

  it('rejects connectors with duplicates or upper case, naming the file', () => {
    write('connectors/b1.json', { level: 'B1', connectors: ['and', 'But', 'and'] });
    expect(errors()).toMatch(/connectors\/b1\.json: connectors\.1 — .*lower case/);
    expect(errors()).toMatch(/connectors\/b1\.json: connectors\.2 — duplicate 'and'/);
  });

  it('rejects a connectors file whose name does not match its level', () => {
    write('connectors/b2.json', { level: 'B1', connectors: ['and'] });
    expect(errors()).toMatch(/connectors\/b2\.json: level — /);
  });

  it('rejects a connectors file with invalid JSON', () => {
    mkdirSync(join(contentDir, 'connectors'), { recursive: true });
    writeFileSync(join(contentDir, 'connectors', 'b1.json'), '{ nope');
    expect(errors()).toMatch(/connectors\/b1\.json: \(invalid JSON\)/);
  });
});

describe('validateContent (vocabulary decks)', () => {
  const errors = () => run().errors.join('\n');
  const DECK = 'b1/vocabulary/b1-vocabulary-deck-0001.json';

  it('accepts a valid deck and counts it', () => {
    write(DECK, deckFixture());
    const result = run();
    expect(result.errors).toEqual([]);
    expect(result.decks).toBe(1);
  });

  it('reports schema errors, naming the file', () => {
    const deck = deckFixture();
    wordAt(deck, 0).example = 'no gap here';
    write(DECK, deck);
    expect(errors()).toMatch(/b1\/vocabulary\/b1-vocabulary-deck-0001\.json: words\.0\.example — /);
  });

  it('rejects a deck whose file name is not <id>.json', () => {
    write('b1/vocabulary/work.json', deckFixture());
    expect(errors()).toMatch(/b1\/vocabulary\/work\.json: id — .*must match the file name/);
  });

  it('rejects a deck in the folder of another level', () => {
    write('b1/vocabulary/b2-vocabulary-deck-0001.json', {
      ...deckFixture({ id: 'b2-vocabulary-deck-0001', level: 'B2' }),
      words: [{ ...wordAt(deckFixture(), 0), id: 'b2-word-rely-verb' }],
    });
    expect(errors()).toMatch(/level — 'B2' does not match the folder 'b1'/);
  });

  it('rejects a word id used by two decks, naming both files', () => {
    write(DECK, deckFixture());
    write(
      'b1/vocabulary/b1-vocabulary-deck-0002.json',
      deckFixture({ id: 'b1-vocabulary-deck-0002' }),
    );
    expect(errors()).toMatch(
      /b1-vocabulary-deck-0002\.json: words\.0\.id — duplicate word id 'b1-word-rely-verb' \(also in b1\/vocabulary\/b1-vocabulary-deck-0001\.json\)/,
    );
  });

  it('rejects a word above the level of the deck (CEFR-J)', () => {
    const deck = deckFixture();
    deck.words[0] = {
      ...wordAt(deck, 0),
      id: 'b1-word-ubiquitous-adj',
      word: 'ubiquitous',
      answer: 'ubiquitous',
      example: 'Phones are ___ now.',
    };
    write(DECK, deck);
    expect(errors()).toMatch(/words\.0\.word — 'ubiquitous' is above B1/);
  });

  it('accepts a word above the level when the deck lists it in allowedWords', () => {
    const deck = deckFixture({ allowedWords: ['ubiquitous'] });
    deck.words[0] = {
      ...wordAt(deck, 0),
      id: 'b1-word-ubiquitous-adj',
      word: 'ubiquitous',
      answer: 'ubiquitous',
      example: 'Phones are ___ now.',
    };
    write(DECK, deck);
    expect(run().errors).toEqual([]);
  });

  describe('B2 deck rules', () => {
    const B2DECK = 'b2/vocabulary/b2-vocabulary-deck-0001.json';
    const mk = (id: string, word: string, partOfSpeech: DeckWord['partOfSpeech'] = 'verb') => ({
      ...wordAt(deckFixture(), 0),
      id: `b2-word-${id}`,
      word,
      partOfSpeech,
      answer: word,
    });
    const b2Deck = (words: DeckWord[], extra: Partial<VocabularyDeck> = {}) =>
      deckFixture({ id: 'b2-vocabulary-deck-0001', level: 'B2', words, ...extra });

    it('accepts a B2 deck with at least 60% B2 words', () => {
      write(
        B2DECK,
        b2Deck([
          mk('tackle-verb', 'tackle'),
          mk('reluctant-adj', 'reluctant', 'adjective'),
          mk('rely-verb', 'rely'),
        ]),
      );
      expect(run().errors).toEqual([]);
    });

    it('rejects a B2 deck with fewer than 60% B2 words', () => {
      write(
        B2DECK,
        b2Deck([
          mk('tackle-verb', 'tackle'),
          mk('rely-verb', 'rely'),
          mk('company-noun', 'company', 'noun'),
        ]),
      );
      expect(errors()).toMatch(
        /b2-vocabulary-deck-0001\.json: words — only 33% of the words are B2/,
      );
    });

    it('weighs a phrase as its highest-ranked token', () => {
      write(B2DECK, b2Deck([mk('rely-on-phrase', 'rely on tackle', 'phrase')]));
      expect(run().errors).toEqual([]);
    });

    it('counts allowedWords as B2 for the 60% rule', () => {
      write(
        B2DECK,
        b2Deck(
          [
            mk('ubiquitous-adj', 'ubiquitous', 'adjective'),
            mk('omnipresent-adj', 'omnipresent', 'adjective'),
            mk('rely-verb', 'rely'),
          ],
          {
            allowedWords: ['ubiquitous', 'omnipresent'],
          },
        ),
      );
      expect(run().errors).toEqual([]);
    });

    it('does not apply the 60% rule to B1 decks', () => {
      write(DECK, deckFixture());
      expect(run().errors).toEqual([]);
    });

    it('rejects a B2 deck word already in a B1 deck', () => {
      write(DECK, deckFixture());
      write(B2DECK, b2Deck([mk('rely-verb', 'Rely'), mk('tackle-verb', 'tackle')]));
      expect(errors()).toMatch(
        /b2-vocabulary-deck-0001\.json: words\.0\.word — 'Rely' \(same part of speech\) is already in a B1 deck/,
      );
    });

    it('allows the same word in B2 with another part of speech', () => {
      write(DECK, deckFixture());
      write(
        B2DECK,
        b2Deck([
          mk('rely-noun', 'rely', 'noun'),
          mk('tackle-verb', 'tackle'),
          mk('reluctant-adj', 'reluctant', 'adjective'),
        ]),
      );
      expect(run().errors).toEqual([]);
    });
  });

  it('does not read the vocabulary folder as tasks', () => {
    write(DECK, deckFixture());
    expect(run().taskFiles).toBe(6);
  });
});
