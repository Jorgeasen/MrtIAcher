import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { TaskContent } from '../../content/taskContent';
import { fixtureFiles } from '../../test/fixtures/content';
import { readingText } from './reviewText';

const catalog = createContentCatalog(fixtureFiles);

function task(id: string): TaskContent {
  const found = catalog.get(id);
  if (!found) throw new Error(`no task ${id}`);
  return found;
}

it('fills the gaps of a gapped text with the correct candidates, marked as filled', () => {
  const text = readingText(task('b1-reading-gapped-text-0001'));
  expect(text?.title).toBe('A short story');
  expect(text?.paragraphs).toHaveLength(2);
  expect(text?.paragraphs[0]?.slice(0, 3)).toEqual([
    { text: 'Sentence 1 is short ', filled: false },
    { text: 'it was very cold', filled: true },
    { text: '. Sentence 2 is short ', filled: false },
  ]);
  const joined = text?.paragraphs[1]?.map((s) => s.text).join('');
  expect(joined).toBe(
    'Sentence 6 is short because he was late. Sentence 7 is short and then it stopped. ' +
      'Sentence 8 is short they sat together. Sentence 9 is short the shop was closed. ' +
      'Sentence 10 is short he forgot his keys.',
  );
});

it('shows the text of other reading tasks as it is', () => {
  const text = readingText(task('b1-reading-multiple-choice-0001'));
  expect(text?.paragraphs.length).toBeGreaterThan(0);
  expect(text?.paragraphs.every((p) => p.length === 1 && !p[0]?.filled)).toBe(true);
});

it('has no separate text for matching without a stimulus (the paragraphs are the items) or listening', () => {
  expect(readingText(task('b1-reading-matching-0001'))).toBeUndefined();
  expect(readingText(task('b1-listening-sentence-completion-0001'))).toBeUndefined();
});
