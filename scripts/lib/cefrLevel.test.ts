import { describe, expect, it } from 'vitest';
import { checkCefrLevel, joinTurns, lemmaCandidates, tokenize } from './cefrLevel.ts';

const simple = `Last summer my family went to the beach for a week. We stayed in a small hotel near the sea.
Every morning we had breakfast on the terrace, and then we walked to the beach. My brother loves swimming,
but I prefer reading a book under the sun. In the evening we usually ate fish in a restaurant. It was a
really nice holiday, and I would like to go back next year. Maybe my friends will come with us.`;

const b1Text = `I have been learning English for three years because I want to work in a hotel. Although the
grammar is sometimes difficult, I enjoy talking to tourists and I am trying to improve my vocabulary. Last
month I took part in a course, and the teacher told us that we should practise every day. I think it is
important to listen to the radio and to read the news, even if you do not understand everything.`;

const academic = `The epistemological ramifications of contemporary neuroscientific paradigms necessitate a
fundamental reconceptualisation of volitional agency. Notwithstanding methodological heterogeneity, the
aforementioned interdisciplinary discourse substantiates multifaceted hypotheses regarding
socioeconomic stratification and its concomitant ramifications for institutional legitimacy.`;

it('tokenize drops numbers and names, keeps sentence-initial English words', () => {
  const tokens = tokenize('Maria met John in 2020. Then they saw Maria.');
  expect(tokens.words).toEqual(['met', 'in', 'then', 'they', 'saw']);
  expect(tokens.sentences).toBe(2);
});

it('tokenize handles contractions and the gap markers', () => {
  expect(tokenize("I don't know. It's fine {{gap:a1}} ok.").words).toEqual([
    'i',
    'do',
    'know',
    'it',
    'fine',
    'ok',
  ]);
});

it('lemmaCandidates covers regular inflections', () => {
  expect(lemmaCandidates('stopped')).toContain('stop');
  expect(lemmaCandidates('studies')).toContain('study');
  expect(lemmaCandidates('making')).toContain('make');
  expect(lemmaCandidates('went')).toContain('go');
});

it('accepts a simple A2/B1 text at B1', () => {
  expect(checkCefrLevel(simple, 'B1').ok).toBe(true);
  expect(checkCefrLevel(b1Text, 'B1').ok).toBe(true);
});

it('rejects an academic C1 text at B1 and at B2, with a useful detail', () => {
  const b1 = checkCefrLevel(academic, 'B1');
  expect(b1.ok).toBe(false);
  expect(b1.details).toMatch(/above-level/);
  expect(checkCefrLevel(academic, 'B2').ok).toBe(false);
});

it('rejects extremely long sentences', () => {
  const long = `${'We went to the shop and '.repeat(12)}we came home.`;
  const result = checkCefrLevel(long, 'B1');
  expect(result.ok).toBe(false);
  expect(result.details).toMatch(/sentence length/);
});

it('is lenient on empty text', () => {
  expect(checkCefrLevel('', 'B1').ok).toBe(true);
});

describe('dialogue false positives', () => {
  it("does not count o'clock as above-level", () => {
    const text = "The train leaves at six o'clock. I get up at seven o'clock every day.";
    const result = checkCefrLevel(text, 'B1');
    expect(result.ok).toBe(true);
    expect(result.details).toMatch(/0\.0% above/);
  });

  it('does not count sentence-initial names that are listed in properNouns', () => {
    const text =
      'Maria is here. Smith is late. Carlota can drive. Olivia likes tea. Bernardo has a car.';
    const properNouns = ['Maria', 'Smith', 'Carlota', 'Olivia', 'Bernardo'];
    expect(tokenize(text, { properNouns }).words).not.toContain('maria');
    expect(checkCefrLevel(text, 'B1', { properNouns }).ok).toBe(true);
    expect(checkCefrLevel(text, 'B1').ok).toBe(false);
  });

  it('does not count a name after an abbreviation such as Dr. or Mr.', () => {
    const text = 'Dr. Smith is in. Mr. Jones is out. Mrs. Brown has the keys.';
    const { words, sentences } = tokenize(text);
    expect(words).not.toContain('smith');
    expect(words).not.toContain('jones');
    expect(sentences).toBe(3);
    expect(checkCefrLevel(text, 'B1').ok).toBe(true);
  });

  it('keeps counting an unknown sentence-initial word that is not a name', () => {
    // 10 words, only the first is above B1 (C1+): 10% > 8%.
    const text = 'Notwithstanding we went home. I like tea. We eat fish.';
    expect(tokenize(text).words[0]).toBe('notwithstanding');
    const result = checkCefrLevel(text, 'B1');
    expect(result.ok).toBe(false);
    expect(result.details).toMatch(/notwithstanding/);
    expect(checkCefrLevel(text, 'B1', { properNouns: ['Notwithstanding'] }).ok).toBe(true);
  });

  it('skips a sentence-initial name that also appears capitalised mid-sentence', () => {
    const text = joinTurns(['Maria: Hello. Tom: Hi, Maria.', 'Maria is here']);
    expect(tokenize(text).words).not.toContain('maria');
    expect(tokenize(joinTurns(['Maria is here', 'Where is Maria'])).words).not.toContain('maria');
  });

  it('skips a name only at sentence start when listed in properNouns, else counts it', () => {
    const text = 'Maria is here. Maria can swim. Maria likes tea. Maria has a car.';
    expect(tokenize(text).words).toContain('maria');
    expect(tokenize(text, { properNouns: ['Maria'] }).words).not.toContain('maria');
    expect(checkCefrLevel(text, 'B1').ok).toBe(false);
    expect(checkCefrLevel(text, 'B1', { properNouns: ['maria'] }).ok).toBe(true);
  });

  it('treats turns without terminal punctuation as separate sentences', () => {
    const turns = ['Good morning', 'Yes', 'How are you', 'Fine thanks', 'And you', 'Very well'];
    const text = joinTurns(Array.from({ length: 6 }, () => turns).flat());
    expect(tokenize(text).sentences).toBe(36);
    expect(checkCefrLevel(text, 'B1').ok).toBe(true);
  });
});

it('tokenize keeps accented letters inside the word', () => {
  expect(tokenize('We met at the café. Then we left.').words).toEqual([
    'we',
    'met',
    'at',
    'the',
    'café',
    'then',
    'we',
    'left',
  ]);
  expect(tokenize('Los niños comen.').sentences).toBe(1);
});

it('does not treat a capitalised accented mid-sentence word as plain vocabulary', () => {
  expect(tokenize('We saw Émile today.').words).toEqual(['we', 'saw', 'today']);
});

it('words of the repo supplement count as B1, so they pass B1 but not A-level words', () => {
  const text =
    'My brother bought a new smartphone and a laptop. He uses an app to listen to a podcast online.';
  expect(checkCefrLevel(text, 'B1').ok).toBe(true);
});

it('allowedWords of a task are never above-level', () => {
  const text =
    'The zeppelin and the dirigible were near the beach. The zeppelin was big, and we saw a dirigible.';
  expect(checkCefrLevel(text, 'B1').ok).toBe(false);
  expect(checkCefrLevel(text, 'B1', { allowedWords: ['zeppelin', 'dirigible'] }).ok).toBe(true);
});

it('does not count irregular verb forms and fused forms as above-level in B1', () => {
  const text =
    'She said that he meant it. I cannot go. We went home. They bought bread. It was written.';
  expect(checkCefrLevel(text, 'B1').ok).toBe(true);
  for (const word of ['said', 'meant', 'cannot', 'went', 'bought', 'written']) {
    expect(lemmaCandidates(word).length).toBeGreaterThan(1);
  }
  expect(lemmaCandidates('cannot')).toEqual(expect.arrayContaining(['can']));
  expect(lemmaCandidates('said')).toContain('say');
  expect(lemmaCandidates('meant')).toContain('mean');
});

it('still flags a genuinely hard word once irregular forms are mapped', () => {
  expect(checkCefrLevel('Ramifications ramifications ramifications said.', 'B1').ok).toBe(false);
});
