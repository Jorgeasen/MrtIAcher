import { describe, expect, it } from 'vitest';
import type { Attempt } from '../data/attempts';
import { finalizeSection } from '../features/section/sectionHelpers';
import { scoreTask } from '../domain/taskScoring';
import { b2ListeningMultipleChoice, b2ReadingMatching } from '../test/fixtures/b2';
import { getExamSpec } from './examSpecs';
import { checkAgainstExamSpec, taskContentSchema } from './taskContent';
import { toScorableTask } from './toScorableTask';

type Item = Record<string, unknown>;
const items = (t: Record<string, unknown>) => t.items as Item[];

const b2 = getExamSpec('B2');
const specOf = (activity: 'reading' | 'listening', id: string) =>
  b2.activities[activity].tasks.find((t) => t.id === id)!;
const checkB2 = (raw: unknown) => checkAgainstExamSpec(taskContentSchema.parse(raw), b2).join('\n');

function keyOf(task: ReturnType<typeof taskContentSchema.parse>): Record<string, string> {
  if (task.type === 'sentence-completion') throw new Error('unexpected');
  return Object.fromEntries(task.items.map((i) => [i.id, i.answer]));
}

describe('B2 slots', () => {
  it('listening multiple-choice validates against the listening-2 slot of B2', () => {
    const t = b2ListeningMultipleChoice();
    expect(taskContentSchema.safeParse(t).success).toBe(true);
    expect(items(t)).toHaveLength(10);
    expect(items(t).every((i) => (i.options as unknown[]).length === 3)).toBe(true);
    expect((t.stimulus as { kind: string }).kind).toBe('audio');
    expect(checkB2(t)).toBe('');
  });

  it('rejects a B2 listening multiple-choice with 4 options (schema) or 9 items (slot)', () => {
    const four = b2ListeningMultipleChoice();
    (items(four)[0]!.options as unknown[]).push({ id: 'D', text: 'Extra' });
    expect(taskContentSchema.safeParse(four).success).toBe(false);
    const nine = b2ListeningMultipleChoice();
    items(nine).pop();
    expect(checkB2(nine)).toMatch(/items/);
  });

  it('reading-2 B2 matching with reusable options', () => {
    const t = b2ReadingMatching();
    expect(taskContentSchema.safeParse(t).success).toBe(true);
    const keys = items(t).map((i) => i.answer);
    expect(keys).toHaveLength(10);
    expect(new Set(keys).size).toBeLessThan(keys.length);
    expect(checkB2(t)).toBe('');
    (t.options as unknown[]).push({ id: 'F', text: 'Speaker F' });
    expect(checkB2(t)).toMatch(/options — slot 'reading-2' expects 5 options but the task has 6/);
  });
});

describe('B2 scoring', () => {
  it('B2 listening section scores listening-2 multiple-choice out of 10', () => {
    const task = taskContentSchema.parse(b2ListeningMultipleChoice());
    const spec = specOf('listening', 'listening-2');
    const answers = keyOf(task);
    const score = scoreTask(toScorableTask(task, spec), answers);
    expect(score.points).toBe(10);
    expect(score.maxPoints).toBe(10);

    const attempt: Attempt = {
      id: 'a',
      mode: 'section',
      level: 'B2',
      activity: 'listening',
      status: 'in-progress',
      startedAt: 0,
      deadlineAt: 1,
      tasks: [{ taskId: task.id, answers, plays: 0 }],
    };
    const done = finalizeSection(attempt, [{ task, spec }], false, 5);
    expect(done.tasks[0]?.score?.points).toBe(10);
    expect(b2.activities.listening.maxRawScore).toBe(26);
    expect(b2.activities.listening.tasks.reduce((n, t) => n + t.maxScore, 0)).toBe(26);
  });

  it('reading-2 B2 matching scores repeated options without penalty', () => {
    const task = taskContentSchema.parse(b2ReadingMatching());
    const spec = specOf('reading', 'reading-2');
    expect(spec.penaltyPerExtraAnswer).toBe(1);
    const scorable = toScorableTask(task, spec);
    expect(scorable.reusableOptions).toBe(true);
    const keyed = scoreTask(scorable, keyOf(task));
    expect(keyed.points).toBe(10);
    expect(keyed.penalty).toBe(0);
    const allA = scoreTask(scorable, Object.fromEntries(task.items.map((i) => [i.id, 'A'])));
    expect(allA.extraAnswers).toBe(0);
    expect(allA.penalty).toBe(0);
    expect(allA.points).toBe(3);
  });
});
