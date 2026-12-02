import { toScaleMark, type PassRule } from './scoring';

/** Bandas de las hojas de observación: cada criterio se califica con una de ellas. */
export const BANDS = [10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0] as const;
export type Band = (typeof BANDS)[number];

/** Bandas con descriptor en las hojas de observación oficiales (2025/26); las intermedias (9, 7, 5, 2.5) quedan entre dos anclas. */
export const ANCHOR_BANDS = [10, 8, 6.5, 4, 1, 0] as const;
export type AnchorBand = (typeof ANCHOR_BANDS)[number];

export function isBand(value: unknown): value is Band {
  return BANDS.some((band) => band === value);
}

/** Identificadores estables de los criterios de corrección; los nombres visibles van en i18n (`criteria.<id>`). */
export const CRITERION_IDS = [
  'task-fulfilment',
  'organisation',
  'range',
  'accuracy',
  'interaction',
  'phonological-control',
  'mediation-task',
  'mediation-strategies',
] as const;
export type CriterionId = (typeof CRITERION_IDS)[number];

export function isCriterionId(value: unknown): value is CriterionId {
  return CRITERION_IDS.some((id) => id === value);
}

/** Corrección hecha fuera de la app (claude.ai) y guardada con el intento; reutilizable en speaking. */
export interface ExternalGrading {
  status: 'pending' | 'graded';
  marks: Partial<Record<CriterionId, Band>>;
  feedback?: string;
  source?: 'parsed' | 'manual';
  gradedAt?: number;
  /** Criteria the learner marked themselves (speaking: pronunciation is self-assessed). */
  selfAssessed?: CriterionId[];
  /** Bands suggested by the app or claude.ai, before the learner confirms them. */
  suggested?: Partial<Record<CriterionId, Band>>;
}

/** Longitud máxima del feedback guardado. */
export const FEEDBACK_MAX = 20_000;

/** Suma de las bandas de `criteria`; `undefined` si falta alguna. */
export function pointsFor(
  grading: ExternalGrading | undefined,
  criteria: readonly CriterionId[],
): number | undefined {
  if (!grading) return undefined;
  let total = 0;
  for (const id of criteria) {
    const band = grading.marks[id];
    if (band === undefined) return undefined;
    total += band;
  }
  return total;
}

/** Nota en escala de una sección sumando las tareas; 'pending' si alguna no está corregida. */
export function sectionMarkFromPoints(
  points: readonly (number | undefined)[],
  max: number,
  rule: PassRule,
): number | 'pending' {
  let total = 0;
  for (const p of points) {
    if (p === undefined) return 'pending';
    total += p;
  }
  return toScaleMark(total, max, rule);
}
