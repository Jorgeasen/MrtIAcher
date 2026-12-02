import { sectionMarkFromPoints } from './grading';
import type { PassRule } from './scoring';

/** Each speaking part (monologue, dialogue) is marked out of 50 and counted twice (two examiners). */
export const SPEAKING_MARKERS = 2;
const SPEAKING_PART_MAX = 50;
const MEDIATION_PART_MAX = 20;

/** Speaking parts: monologue and dialogue. */
const SPEAKING_PARTS = 2;
/** Two parts /50, each counted SPEAKING_MARKERS times. */
export const SPEAKING_SECTION_MAX = SPEAKING_PARTS * SPEAKING_PART_MAX * SPEAKING_MARKERS;

/** Speaking mark over 200: each part /50 × SPEAKING_MARKERS; 'pending' unless both parts are marked. */
export function speakingSectionMark(
  points: readonly (number | undefined)[],
  rule: PassRule,
): number | 'pending' {
  if (points.length !== SPEAKING_PARTS) return 'pending';
  return sectionMarkFromPoints(
    points.map((p) => (p === undefined ? undefined : p * SPEAKING_MARKERS)),
    SPEAKING_SECTION_MAX,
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
