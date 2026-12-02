import { expect, it } from 'vitest';
import { createContentCatalog } from '../../content/contentCatalog';
import type { Attempt } from '../../data/attempts';
import { writingFixtureFiles } from '../../test/fixtures/writing';
import {
  newWritingTaskAttempt,
  resolveWritingTasks,
  withMedium,
  wordRangeState,
  writingAttemptPath,
} from './writingHelpers';

const catalog = createContentCatalog(writingFixtureFiles);
const PRODUCTION = 'b1-writing-written-production-0001';
const COPRODUCTION = 'b1-writing-written-coproduction-mediation-0001';

it('builds the attempt path', () => {
  expect(writingAttemptPath('abc')).toBe('/writing/attempt/abc');
});

it('creates a practice attempt with an empty text and the chosen medium', () => {
  const task = catalog.getWriting(PRODUCTION);
  if (!task) throw new Error('fixture');
  const a = newWritingTaskAttempt(task, 'paper', 1000);
  expect(a).toMatchObject({
    mode: 'task',
    level: 'B1',
    activity: 'writing',
    status: 'in-progress',
    startedAt: 1000,
    tasks: [{ taskId: PRODUCTION, answers: {}, plays: 0, text: '', medium: 'paper' }],
  });
  expect(a.deadlineAt).toBeUndefined();
});

it('applies one medium to every task of a section', () => {
  const base: Attempt = {
    id: 's',
    mode: 'section',
    level: 'B1',
    activity: 'writing',
    status: 'in-progress',
    startedAt: 0,
    tasks: [
      { taskId: PRODUCTION, answers: {}, plays: 0 },
      { taskId: COPRODUCTION, answers: {}, plays: 0 },
    ],
  };
  expect(withMedium(base, 'paper').tasks.map((t) => [t.text, t.medium])).toEqual([
    ['', 'paper'],
    ['', 'paper'],
  ]);
});

it('resolves the content and the exam-spec slot of each task; null when one is missing', () => {
  const attempt = {
    level: 'B1',
    tasks: [{ taskId: PRODUCTION }, { taskId: COPRODUCTION }],
  } as Attempt;
  const resolved = resolveWritingTasks(attempt, catalog);
  expect(resolved?.map((r) => [r.task.id, r.spec.id, r.spec.wordsMin, r.spec.wordsMax])).toEqual([
    [PRODUCTION, 'writing-1', 125, 150],
    [COPRODUCTION, 'writing-2', 100, 125],
  ]);
  expect(resolveWritingTasks({ ...attempt, tasks: [{ taskId: 'gone' }] } as Attempt, catalog)).toBe(
    null,
  );
});

it('says whether a word count is below, within or above the range', () => {
  expect(wordRangeState(99, 100, 125)).toBe('below');
  expect(wordRangeState(100, 100, 125)).toBe('within');
  expect(wordRangeState(125, 100, 125)).toBe('within');
  expect(wordRangeState(126, 100, 125)).toBe('above');
});
