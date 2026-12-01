import type { ObjectiveTaskType } from './types';

export interface ScorableTask {
  type: ObjectiveTaskType;
  items: { id: string; accepted: string[] }[]; // ids de opción, o variantes de texto en sentence-completion
  reusableOptions: boolean;
  penaltyPerExtraAnswer: number; // 0 si la configuración no lo define
  maxWordsPerAnswer?: number;
}

export type Answers = Record<string, string | undefined>; // itemId → id de opción o texto libre

export interface ItemResult {
  itemId: string;
  status: 'correct' | 'incorrect' | 'unanswered';
  given?: string;
}

export interface TaskScore {
  correct: number;
  extraAnswers: number;
  penalty: number;
  points: number;
  maxPoints: number;
  items: ItemResult[];
}

/** Minúsculas, recortar, colapsar espacios internos y quitar la puntuación de los extremos. */
export function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '');
}

function wordCount(normalized: string): number {
  return normalized === '' ? 0 : normalized.split(' ').length;
}

/** Solo matching y gapped-text tienen opciones de un conjunto compartido que se pueden "gastar". */
function penalisesReuse(task: ScorableTask): boolean {
  return !task.reusableOptions && (task.type === 'matching' || task.type === 'gapped-text');
}

function optionUses(task: ScorableTask, answers: Answers): Map<string, number> {
  const uses = new Map<string, number>();
  for (const item of task.items) {
    const given = answers[item.id]?.trim();
    if (given) uses.set(given, (uses.get(given) ?? 0) + 1);
  }
  return uses;
}

export function scoreTask(task: ScorableTask, answers: Answers): TaskScore {
  const items: ItemResult[] = task.items.map((item) => {
    const raw = answers[item.id];
    if (task.type === 'sentence-completion') {
      const given = normalizeAnswer(raw ?? '');
      if (given === '') return { itemId: item.id, status: 'unanswered' };
      const tooLong =
        task.maxWordsPerAnswer !== undefined && wordCount(given) > task.maxWordsPerAnswer;
      const ok = !tooLong && item.accepted.some((a) => normalizeAnswer(a) === given);
      return { itemId: item.id, status: ok ? 'correct' : 'incorrect', given: raw };
    }
    const given = raw?.trim() ?? '';
    if (given === '') return { itemId: item.id, status: 'unanswered' };
    return {
      itemId: item.id,
      status: item.accepted.includes(given) ? 'correct' : 'incorrect',
      given,
    };
  });

  const correct = items.filter((i) => i.status === 'correct').length;
  let extraAnswers = 0;
  if (penalisesReuse(task)) {
    for (const k of optionUses(task, answers).values()) extraAnswers += k - 1;
  }
  const penalty = extraAnswers * task.penaltyPerExtraAnswer;
  return {
    correct,
    extraAnswers,
    penalty,
    points: Math.max(0, correct - penalty),
    maxPoints: task.items.length,
    items,
  };
}

/** Ids de opción usados en más ítems de los permitidos (para el aviso de la UI). */
export function overusedOptions(task: ScorableTask, answers: Answers): string[] {
  if (!penalisesReuse(task)) return [];
  return [...optionUses(task, answers)].filter(([, k]) => k > 1).map(([id]) => id);
}
