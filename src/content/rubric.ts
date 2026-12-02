import { z } from 'zod';
import { CRITERION_IDS } from '../domain/grading';
import type { CriterionId } from '../domain/grading';
import { LEVELS } from '../domain/types';
import type { Level } from '../domain/types';

/** Claves de las bandas ancla (`ANCHOR_BANDS`) tal como van en el JSON; un test fija que coinciden. */
export const ANCHOR_KEYS = ['10', '8', '6.5', '5', '2.5', '0'] as const;
export type AnchorKey = (typeof ANCHOR_KEYS)[number];

export interface RubricCriterion {
  anchors: Record<AnchorKey, string>; // descriptor de cada banda ancla, en inglés y con palabras propias
}

/** Rúbrica de un nivel: `content/rubrics/<level>.json`. Solo los criterios que el nivel ya califica. */
export interface Rubric {
  level: Level;
  criteria: Partial<Record<CriterionId, RubricCriterion>>;
}

const nonBlank = z.string().refine((s) => s.trim().length > 0, 'must not be blank');

const criterionSchema = z.strictObject({
  anchors: z.strictObject(
    Object.fromEntries(ANCHOR_KEYS.map((key) => [key, nonBlank])) as Record<
      AnchorKey,
      typeof nonBlank
    >,
  ),
});

export const rubricSchema: z.ZodType<Rubric> = z.strictObject({
  level: z.enum(LEVELS),
  criteria: z.strictObject(
    Object.fromEntries(CRITERION_IDS.map((id) => [id, criterionSchema.optional()])) as Record<
      CriterionId,
      z.ZodOptional<typeof criterionSchema>
    >,
  ),
});
