export const LEVELS = ['B1', 'B2'] as const;
export type Level = (typeof LEVELS)[number];

export const ACTIVITIES = ['reading', 'listening', 'writing', 'speaking', 'mediation'] as const;
export type Activity = (typeof ACTIVITIES)[number];

export function isLevel(value: unknown): value is Level {
  return LEVELS.some((level) => level === value);
}

// Tipos de tarea que se corrigen automáticamente (reading y listening).
export const OBJECTIVE_TASK_TYPES = [
  'matching',
  'gapped-text',
  'multiple-choice',
  'sentence-completion',
] as const;
export type ObjectiveTaskType = (typeof OBJECTIVE_TASK_TYPES)[number];

export type ObjectiveActivity = 'reading' | 'listening';

// Tipos de tarea de writing (corrección externa con rúbrica); mismo `type` que su hueco en exam-specs.
export const WRITING_TASK_TYPES = ['written-production', 'written-coproduction-mediation'] as const;
export type WritingTaskType = (typeof WRITING_TASK_TYPES)[number];
