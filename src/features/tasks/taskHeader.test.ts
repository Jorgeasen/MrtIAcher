import i18n from 'i18next';
import { expect, it } from 'vitest';
import { taskCrumb, writingChips } from './taskHeader';

// The test setup has initialised i18next in English.
const t = i18n.getFixedT('en');

it('lists type, word range and level for a writing task', () => {
  expect(
    writingChips({ type: 'written-production', level: 'B1' }, { wordsMin: 100, wordsMax: 125 }, t),
  ).toEqual(['Production', '100–125 words', 'B1']);
});

it('leaves out the word range when the slot has none', () => {
  expect(writingChips({ type: 'written-production', level: 'B1' }, {}, t)).toEqual([
    'Production',
    'B1',
  ]);
  expect(writingChips({ type: 'written-production', level: 'B2' }, { wordsMin: 150 }, t)).toEqual([
    'Production',
    'B2',
  ]);
});

it('places a speaking task in its exam part', () => {
  expect(taskCrumb({ level: 'B1', activity: 'speaking', slot: 'speaking-1' }, t)).toBe(
    'Speaking · Part 1',
  );
});
