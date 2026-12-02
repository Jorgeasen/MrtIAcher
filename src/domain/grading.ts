/** Bandas de las hojas de observación: cada criterio se califica con una de ellas. */
export const BANDS = [10, 9, 8, 7, 6.5, 5, 4, 2.5, 1, 0] as const;
export type Band = (typeof BANDS)[number];

/** Bandas con descriptor propio en las rúbricas; las intermedias (9, 7, 4, 1) quedan entre dos anclas. */
export const ANCHOR_BANDS = [10, 8, 6.5, 5, 2.5, 0] as const;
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
