export const LEVELS = ['B1', 'B2'] as const;
export type Level = (typeof LEVELS)[number];

export const ACTIVITIES = ['reading', 'listening', 'writing', 'speaking', 'mediation'] as const;
export type Activity = (typeof ACTIVITIES)[number];

export function isLevel(value: unknown): value is Level {
  return LEVELS.some((level) => level === value);
}
