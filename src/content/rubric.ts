import { z } from 'zod';
import { CRITERION_IDS } from '../domain/grading';
import type { CriterionId } from '../domain/grading';
import { LEVELS } from '../domain/types';
import type { Level } from '../domain/types';

/** Claves de las bandas ancla (`ANCHOR_BANDS`) tal como van en el JSON; un test fija que coinciden. */
export const ANCHOR_KEYS = ['10', '8', '6.5', '4', '1', '0'] as const;
export type AnchorKey = (typeof ANCHOR_KEYS)[number];

export interface RubricCriterion {
  anchors: Record<AnchorKey, string>; // descriptor de cada banda ancla, en inglés y con palabras propias
}

export type RubricCriteria = Partial<Record<CriterionId, RubricCriterion>>;

/** Tipos de tarea oral; cada uno puede tener su propio juego de criterios. */
export const ORAL_TASK_TYPES = ['oral-monologue', 'oral-dialogue', 'oral-mediation'] as const;
export type OralTaskType = (typeof ORAL_TASK_TYPES)[number];

/**
 * Rúbrica de un nivel: `content/rubrics/<level>.json`. Solo los criterios que el nivel ya califica.
 * `written` son los criterios de writing (y mediación escrita); `oral`, opcional, trae los de cada
 * tipo de tarea oral (`oral-monologue`, `oral-dialogue`, `oral-mediation`).
 */
export interface Rubric {
  level: Level;
  written: RubricCriteria;
  oral?: Partial<Record<OralTaskType, RubricCriteria>>;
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

const criteriaSchema = z.strictObject(
  Object.fromEntries(CRITERION_IDS.map((id) => [id, criterionSchema.optional()])) as Record<
    CriterionId,
    z.ZodOptional<typeof criterionSchema>
  >,
);

export const rubricSchema: z.ZodType<Rubric> = z.strictObject({
  level: z.enum(LEVELS),
  written: criteriaSchema,
  oral: z
    .strictObject(
      Object.fromEntries(
        ORAL_TASK_TYPES.map((type) => [type, criteriaSchema.optional()]),
      ) as Record<OralTaskType, z.ZodOptional<typeof criteriaSchema>>,
    )
    .optional(),
});
