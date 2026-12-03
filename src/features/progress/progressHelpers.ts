import type { ExamResult } from '../../domain/scoring';
import type { Activity } from '../../domain/types';
import { ACTIVITIES } from '../../domain/types';
import { startOfLocalDay } from '../../domain/vocab/answer';
import type { VocabCard } from '../../domain/vocab/types';

export interface PassThresholds {
  minPerActivity: number;
  minMean: number;
}

/**
 * The activity holding the learner back: the lowest mark below the per-activity minimum; else the
 * first activity without a mark (`untried` if never practised, `pending` if waiting for marks);
 * else, when the mean is short, the lowest mark. Undefined when none.
 */
export function holdingBack(
  result: ExamResult,
  rule: PassThresholds,
  untried: Partial<Record<Activity, boolean>> = {},
): { activity: Activity; kind: 'low' | 'pending' | 'untried' } | undefined {
  const numeric = ACTIVITIES.flatMap((activity) => {
    const mark = result.activities[activity].mark;
    return typeof mark === 'number' ? [{ activity, mark }] : [];
  }).sort((a, b) => a.mark - b.mark);
  const lowest = numeric[0];
  if (lowest && lowest.mark < rule.minPerActivity)
    return { activity: lowest.activity, kind: 'low' };
  const pending = ACTIVITIES.find((a) => result.activities[a].mark === 'pending');
  if (pending) return { activity: pending, kind: untried[pending] ? 'untried' : 'pending' };
  if (lowest && result.mean !== null && result.mean < rule.minMean) {
    return { activity: lowest.activity, kind: 'low' };
  }
  return undefined;
}

/** Marks still missing to reach `target` (0 when reached), rounded to one decimal. */
export function distanceTo(mark: number, target: number): number {
  return Math.max(0, Math.round((target - mark) * 10) / 10);
}

/** The last `count` local days ending today, oldest first (calendar-safe across DST). */
export function lastDays(now: number, count: number): number[] {
  const days: number[] = [];
  const date = new Date(startOfLocalDay(now));
  for (let i = 0; i < count; i++) {
    days.unshift(date.getTime());
    date.setDate(date.getDate() - 1);
  }
  return days;
}

/** Recognise cards of the given words: graduated to review = learned, any other state = learning. */
export function vocabCounts(
  cards: readonly VocabCard[],
  wordIds: ReadonlySet<string>,
): { learned: number; learning: number } {
  let learned = 0;
  let learning = 0;
  for (const card of cards) {
    if (card.kind !== 'recognise' || !wordIds.has(card.wordId)) continue;
    if (card.fsrs.state === 2) learned += 1;
    else learning += 1;
  }
  return { learned, learning };
}
