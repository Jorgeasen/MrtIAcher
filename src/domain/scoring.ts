import { ACTIVITIES, type Activity } from './types';

export interface PassRule {
  scale: number; // 10
  decimals: number; // 1
  minPerActivity: number; // 5
  minMean: number; // 6.5
  keepThreshold: number; // 6.5 (septiembre)
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Puntuación bruta → escala (lineal, redondeo a `decimals`). */
export function toScaleMark(raw: number, max: number, rule: PassRule): number {
  if (!Number.isFinite(raw) || !Number.isFinite(max) || max <= 0) {
    throw new RangeError(`Puntuación inválida: ${raw}/${max}`);
  }
  if (raw < 0 || raw > max) {
    throw new RangeError(`Puntuación fuera de rango: ${raw} (máximo ${max})`);
  }
  // Multiplicar antes de dividir evita errores binarios en los empates (p. ej. 119/200).
  const factor = 10 ** rule.decimals;
  return Math.round((raw * rule.scale * factor) / max) / factor;
}

export type ActivityMark = number | 'absent' | 'pending'; // número ya en escala 0–10
export type ActivityOutcome = 'passed' | 'failed' | 'absent' | 'pending';
export interface ExamResult {
  activities: Record<Activity, { mark: ActivityMark; outcome: ActivityOutcome }>;
  mean: number | null; // media exacta redondeada a 2 decimales (solo para mostrar)
  outcome: 'apto' | 'no-apto' | 'pending';
}

export function computeExamResult(
  marks: Record<Activity, ActivityMark>,
  rule: PassRule,
): ExamResult {
  const activities = {} as ExamResult['activities'];
  let anyAbsent = false;
  let anyPending = false;
  let anyFailed = false;
  let sum = 0;
  for (const activity of ACTIVITIES) {
    const mark = marks[activity];
    let outcome: ActivityOutcome;
    if (mark === 'absent') {
      outcome = 'absent';
      anyAbsent = true;
    } else if (mark === 'pending') {
      outcome = 'pending';
      anyPending = true;
    } else {
      if (!Number.isFinite(mark) || mark < 0 || mark > rule.scale) {
        throw new RangeError(`Nota fuera de rango en ${activity}: ${mark}`);
      }
      sum += mark;
      if (mark < rule.minPerActivity) {
        outcome = 'failed';
        anyFailed = true;
      } else {
        outcome = 'passed';
      }
    }
    activities[activity] = { mark, outcome };
  }
  const allNumeric = !anyAbsent && !anyPending;
  const count = ACTIVITIES.length;
  const mean = allNumeric ? roundTo(sum / count, 2) : null;
  let outcome: ExamResult['outcome'];
  if (anyAbsent || anyFailed) outcome = 'no-apto';
  else if (anyPending) outcome = 'pending';
  else outcome = sum >= rule.minMean * count - 1e-9 ? 'apto' : 'no-apto';
  return { activities, mean, outcome };
}

export type RetakeDecision = 'kept' | 'mandatory' | 'optional';

export function planExtraordinary(
  ordinary: ExamResult,
  rule: PassRule,
): Record<Activity, RetakeDecision> {
  const plan = {} as Record<Activity, RetakeDecision>;
  for (const activity of ACTIVITIES) {
    const { mark } = ordinary.activities[activity];
    if (mark === 'pending') {
      throw new Error(`La convocatoria ordinaria tiene "${activity}" pendiente`);
    }
    if (mark === 'absent' || mark < rule.minPerActivity) plan[activity] = 'mandatory';
    else if (mark >= rule.keepThreshold) plan[activity] = 'kept';
    else plan[activity] = 'optional';
  }
  return plan;
}

/** Combina ordinaria y extraordinaria: kept conserva la ordinaria; optional se queda con la mejor; mandatory usa la extraordinaria. */
export function mergeExtraordinary(
  ordinary: ExamResult,
  extraordinary: Partial<Record<Activity, ActivityMark>>,
  rule: PassRule,
): ExamResult {
  const plan = planExtraordinary(ordinary, rule);
  const merged = {} as Record<Activity, ActivityMark>;
  const optionalPending: Activity[] = [];
  for (const activity of ACTIVITIES) {
    const before = ordinary.activities[activity].mark;
    const after = extraordinary[activity];
    if (plan[activity] === 'kept') {
      merged[activity] = before;
    } else if (plan[activity] === 'mandatory') {
      merged[activity] = after ?? 'absent';
    } else if (typeof after === 'number' && typeof before === 'number') {
      merged[activity] = Math.max(before, after);
    } else if (after === 'pending') {
      optionalPending.push(activity);
      merged[activity] = before;
    } else {
      merged[activity] = before;
    }
  }
  const result = computeExamResult(merged, rule);
  if (optionalPending.length === 0 || result.outcome === 'apto') return result;
  // Un retake opcional pendiente no puede bajar la nota: si ya es Apto con junio se mantiene;
  // si no, esas actividades quedan pendientes y el resultado no es definitivo.
  const pendingMarks = { ...merged };
  for (const activity of optionalPending) pendingMarks[activity] = 'pending';
  return computeExamResult(pendingMarks, rule);
}
