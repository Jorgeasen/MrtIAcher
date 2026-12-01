import { expect, it } from 'vitest';
import { checkCefrLevel, lemmaCandidates, tokenize } from './cefrLevel.ts';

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

it('tokenize drops numbers and mid-sentence proper names, keeps sentence-initial words', () => {
  const tokens = tokenize('Maria met John in 2020. Then they left.');
  expect(tokens.words).toEqual(['maria', 'met', 'in', 'then', 'they', 'left']);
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
