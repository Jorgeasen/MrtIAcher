import { sectionMarkFromPoints } from './grading';
import type { PassRule } from './scoring';

/** Each speaking part (monologue, dialogue) is marked out of 50 and counted twice (two examiners). */
export const SPEAKING_MARKERS = 2;
const SPEAKING_PART_MAX = 50;
const MEDIATION_PART_MAX = 20;

/** Speaking mark: every part /50 × SPEAKING_MARKERS, over 200 for two parts; 'pending' if any is missing. */
export function speakingSectionMark(
  points: readonly (number | undefined)[],
  rule: PassRule,
): number | 'pending' {
  return sectionMarkFromPoints(
    points.map((p) => (p === undefined ? undefined : p * SPEAKING_MARKERS)),
    points.length * SPEAKING_PART_MAX * SPEAKING_MARKERS,
    rule,
  );
}

/** Mediation mark: oral /20 + written /20, over 40; 'pending' if either is missing. */
export function mediationActivityMark(
  oral: number | undefined,
  written: number | undefined,
  rule: PassRule,
): number | 'pending' {
  return sectionMarkFromPoints([oral, written], MEDIATION_PART_MAX * 2, rule);
}
