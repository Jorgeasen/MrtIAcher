import { z } from 'zod';
import { ACTIVITIES, LEVELS } from '../domain/types';
import type { Activity, Level } from '../domain/types';
import type { PassRule } from '../domain/scoring';
import { CRITERION_IDS } from '../domain/grading';
import type { CriterionId } from '../domain/grading';

export const TASK_TYPES = [
  'matching', // asignar ítems a opciones (títulos, fragmentos, hablantes) con distractores
  'gapped-text', // huecos rellenados desde una lista de frases/fragmentos
  'multiple-choice', // A/B/C
  'sentence-completion', // respuesta abierta corta (p. ej. una palabra)
  'written-production',
  'written-coproduction-mediation', // tarea integrada: puntúa en writing y en mediation
  'oral-monologue',
  'oral-dialogue',
  'oral-mediation',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export interface TaskSpec {
  id: string; // único dentro del examen, p. ej. 'reading-1'
  type: TaskType;
  maxScore: number; // puntos brutos de esta tarea dentro de su actividad
  items?: number; // tareas por ítems
  distractors?: number; // opciones sobrantes (matching/gapped-text)
  options?: number; // multiple-choice: nº de opciones por ítem (3); matching con opciones reutilizables: nº de opciones (p. ej. 5 hablantes)
  maxWordsPerAnswer?: number; // sentence-completion
  /**
   * Puntos que se restan por cada "respuesta de más" (1 en 2025/26). Una respuesta de más es dar más
   * de una respuesta en un ítem o, en matching y gapped-text con opciones no reutilizables, usar una
   * misma opción en más ítems de los que admite la clave: si una opción aparece en k ítems, son k − 1
   * respuestas de más. El ítem cuya clave es esa opción sigue puntuando, y la puntuación de la tarea
   * nunca baja de 0. Con opciones reutilizables (`reusableOptions` del contenido) no hay respuestas de más.
   */
  penaltyPerExtraAnswer?: number;
  playCount?: number; // listening
  readingTimeSeconds?: number; // listening guiado: lectura previa de la tarea (120)
  reviewTimeSeconds?: number; // listening guiado: repaso tras la segunda escucha (60)
  pauseBetweenPlaysSeconds?: number; // listening guiado: pausa entre las dos escuchas
  maxTaskMinutes?: number; // listening: duración máxima de una tarea completa (15)
  wordsMin?: number;
  wordsMax?: number; // escritas
  speakingMinutesMin?: number;
  speakingMinutesMax?: number; // orales
  prepMinutes?: number; // orales: preparación propuesta al practicar solo esta tarea
  mode?: 'individual' | 'pair';
  sharedWith?: string; // id de la tarea cuyo texto se reutiliza (mediación escrita → writing-2)
  rubric?: { criteria: CriterionId[]; markers: 1 | 2 }; // ids estables; nombres visibles en i18n `criteria.<id>`
  assumption?: string; // texto si algún dato de esta tarea es una suposición
}

export interface ActivitySpec {
  maxRawScore: number; // = suma de maxScore de sus tareas (refine)
  durationMinutes: number | null; // null si la duración la fija la sesión oral conjunta
  maxWords?: number; // reading: máximo oficial de palabras de los textos de toda la sección
  prepMinutes?: number; // speaking: preparación oficial de las tres tareas orales juntas (20)
  tasks: TaskSpec[];
}

export interface ExamSpec {
  level: Level;
  validFor: string; // '2025-2026'
  sources: { title: string; url: string }[]; // ≥ 1, url válida
  rubricBands: number[]; // [10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0]
  passRule: PassRule;
  activities: Record<Activity, ActivitySpec>; // las 5, ni más ni menos
}

const positive = z.number().positive();
const nonNegativeInt = z.number().int().nonnegative();

export const taskSpecSchema: z.ZodType<TaskSpec> = z.strictObject({
  id: z.string().min(1),
  type: z.enum(TASK_TYPES),
  maxScore: positive,
  items: nonNegativeInt.optional(),
  distractors: nonNegativeInt.optional(),
  options: z.number().int().min(2).optional(),
  maxWordsPerAnswer: z.number().int().positive().optional(),
  penaltyPerExtraAnswer: z.number().nonnegative().optional(),
  playCount: z.number().int().positive().optional(),
  readingTimeSeconds: positive.optional(),
  reviewTimeSeconds: positive.optional(),
  pauseBetweenPlaysSeconds: positive.optional(),
  maxTaskMinutes: positive.optional(),
  wordsMin: z.number().int().positive().optional(),
  wordsMax: z.number().int().positive().optional(),
  speakingMinutesMin: positive.optional(),
  speakingMinutesMax: positive.optional(),
  prepMinutes: positive.optional(),
  mode: z.enum(['individual', 'pair']).optional(),
  sharedWith: z.string().min(1).optional(),
  rubric: z
    .strictObject({
      criteria: z.array(z.enum(CRITERION_IDS)).min(1),
      markers: z.union([z.literal(1), z.literal(2)]),
    })
    .optional(),
  assumption: z.string().min(1).optional(),
});

const activitySpecSchema: z.ZodType<ActivitySpec> = z.strictObject({
  maxRawScore: positive,
  durationMinutes: z.number().int().positive().nullable(),
  maxWords: z.number().int().positive().optional(),
  prepMinutes: positive.optional(),
  tasks: z.array(taskSpecSchema).min(1),
});

const passRuleSchema: z.ZodType<PassRule> = z.strictObject({
  scale: positive,
  decimals: nonNegativeInt,
  minPerActivity: z.number().nonnegative(),
  minMean: z.number().nonnegative(),
  keepThreshold: z.number().nonnegative(),
});

const activitiesShape = Object.fromEntries(
  ACTIVITIES.map((a) => [a, activitySpecSchema]),
) as Record<Activity, z.ZodType<ActivitySpec>>;

export const examSpecSchema: z.ZodType<ExamSpec> = z
  .strictObject({
    level: z.enum(LEVELS),
    validFor: z.string().regex(/^\d{4}-\d{4}$/, 'must look like 2025-2026'),
    sources: z.array(z.strictObject({ title: z.string().min(1), url: z.url() })).min(1),
    rubricBands: z.array(z.number().min(0).max(10)).min(2),
    passRule: passRuleSchema,
    activities: z.strictObject(activitiesShape),
  })
  .superRefine((spec, ctx) => {
    const bands = spec.rubricBands;
    for (let i = 1; i < bands.length; i += 1) {
      if (bands[i]! >= bands[i - 1]!) {
        ctx.addIssue({
          code: 'custom',
          path: ['rubricBands', i],
          message: 'rubricBands must be strictly descending',
        });
      }
    }

    const seen = new Set<string>();
    const allIds = new Set<string>();
    for (const activity of ACTIVITIES) {
      for (const task of spec.activities[activity].tasks) allIds.add(task.id);
    }

    for (const activity of ACTIVITIES) {
      const spec_ = spec.activities[activity];
      const sum = spec_.tasks.reduce((acc, t) => acc + t.maxScore, 0);
      if (Math.abs(sum - spec_.maxRawScore) > 1e-9) {
        ctx.addIssue({
          code: 'custom',
          path: ['activities', activity, 'maxRawScore'],
          message: `maxRawScore (${spec_.maxRawScore}) must equal the sum of its tasks' maxScore (${sum}) in activity '${activity}'`,
        });
      }
      spec_.tasks.forEach((task, index) => {
        const path = ['activities', activity, 'tasks', index];
        if (seen.has(task.id)) {
          ctx.addIssue({
            code: 'custom',
            path: [...path, 'id'],
            message: `duplicate task id '${task.id}'`,
          });
        }
        seen.add(task.id);
        if (
          task.wordsMin !== undefined &&
          task.wordsMax !== undefined &&
          task.wordsMin > task.wordsMax
        ) {
          ctx.addIssue({
            code: 'custom',
            path: [...path, 'wordsMin'],
            message: `wordsMin (${task.wordsMin}) must not be greater than wordsMax (${task.wordsMax})`,
          });
        }
        if (
          task.speakingMinutesMin !== undefined &&
          task.speakingMinutesMax !== undefined &&
          task.speakingMinutesMin > task.speakingMinutesMax
        ) {
          ctx.addIssue({
            code: 'custom',
            path: [...path, 'speakingMinutesMin'],
            message: `speakingMinutesMin (${task.speakingMinutesMin}) must not be greater than speakingMinutesMax (${task.speakingMinutesMax})`,
          });
        }
        if (task.sharedWith !== undefined && task.sharedWith === task.id) {
          ctx.addIssue({
            code: 'custom',
            path: [...path, 'sharedWith'],
            message: `sharedWith '${task.sharedWith}' must not be the task's own id`,
          });
        } else if (task.sharedWith !== undefined && !allIds.has(task.sharedWith)) {
          ctx.addIssue({
            code: 'custom',
            path: [...path, 'sharedWith'],
            message: `sharedWith '${task.sharedWith}' does not match any task id`,
          });
        }
      });
    }
  });

/**
 * Criterios con los que se califica el texto de una tarea: los de su propia rúbrica (`own`) y, si una
 * tarea de mediación reutiliza ese texto (`sharedWith === taskSpec.id`), los de esa mediación.
 */
export function gradedCriteria(
  spec: ExamSpec,
  taskSpec: TaskSpec,
): { own: CriterionId[]; mediation: CriterionId[] } {
  const shared = spec.activities.mediation.tasks.find((t) => t.sharedWith === taskSpec.id);
  return {
    own: [...(taskSpec.rubric?.criteria ?? [])],
    mediation: [...(shared?.rubric?.criteria ?? [])],
  };
}
