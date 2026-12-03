import type { ObjectiveTaskType, OralTaskType, WritingTaskType } from './types';
import { normalizeTopic } from './topic';

export interface TaskRef {
  id: string;
  slot: string;
  type: ObjectiveTaskType | WritingTaskType | OralTaskType;
  topic: string;
}

/** `recentIds` va de la más reciente a la más antigua (índice 0 = la más reciente). */
function pickOne(
  candidates: TaskRef[],
  recentIds: readonly string[],
  random: () => number,
): TaskRef | null {
  if (candidates.length === 0) return null;
  const fresh = candidates.filter((t) => !recentIds.includes(t.id));
  if (fresh.length > 0)
    return fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))] ?? null;
  // todas recientes: la menos reciente (índice más alto en recentIds)
  return candidates.reduce((best, t) =>
    recentIds.indexOf(t.id) > recentIds.indexOf(best.id) ? t : best,
  );
}

export function selectPracticeTask(
  pool: TaskRef[],
  filter: { type?: ObjectiveTaskType | WritingTaskType | OralTaskType },
  recentIds: readonly string[],
  random: () => number,
): TaskRef | null {
  const candidates = pool.filter((t) => filter.type === undefined || t.type === filter.type);
  return pickOne(candidates, recentIds, random);
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Una tarea por slot, en el orden de `slots`; null si algún slot no tiene tareas. */
export function composeSection(
  slots: readonly string[],
  pool: TaskRef[],
  recentIds: readonly string[],
  random: () => number,
): TaskRef[] | null {
  const perSlot = slots.map((slot) => pool.filter((t) => t.slot === slot));
  if (perSlot.some((c) => c.length === 0)) return null;

  // Per slot: fresh tasks first (random), then the recent ones, least recent first.
  const freshOrders = perSlot.map((c) =>
    shuffled(
      c.filter((t) => !recentIds.includes(t.id)),
      random,
    ),
  );
  const staleOrders = perSlot.map((c) =>
    c
      .filter((t) => recentIds.includes(t.id))
      .sort((x, y) => recentIds.indexOf(y.id) - recentIds.indexOf(x.id)),
  );
  const search = (orders: TaskRef[][]): TaskRef[] | null => {
    const chosen: TaskRef[] = [];
    const topics = new Set<string>();
    const go = (i: number): boolean => {
      if (i === orders.length) return true;
      for (const t of orders[i] ?? []) {
        const topic = normalizeTopic(t.topic);
        if (topics.has(topic)) continue;
        chosen.push(t);
        topics.add(topic);
        if (go(i + 1)) return true;
        chosen.pop();
        topics.delete(topic);
      }
      return false;
    };
    return go(0) ? chosen : null;
  };
  // First an entirely fresh section; otherwise fresh-first with recent ones as the fallback.
  const found =
    search(freshOrders) ?? search(freshOrders.map((f, i) => [...f, ...(staleOrders[i] ?? [])]));
  if (found) return found;

  // Tema imposible de cumplir: se elige por slot, prefiriendo lo no reciente.
  const fallback = perSlot.map((c) => pickOne(c, recentIds, random));
  return fallback.every((t): t is TaskRef => t !== null) ? fallback : null;
}
