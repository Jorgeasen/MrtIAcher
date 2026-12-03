import { normalizeTopic } from '../domain/topic';
import type { TaskRef } from '../domain/taskSelection';

export interface SlotCoverage {
  counts: Record<string, number>;
  duplicateTopics: string[];
}

/** Tasks per slot (0 for empty slots) and the topics (normalised: trimmed, lower-case, hyphens as spaces) used by more than one task. */
export function slotCoverage(refs: TaskRef[], slots: readonly string[]): SlotCoverage {
  const counts: Record<string, number> = Object.fromEntries(slots.map((s) => [s, 0]));
  const topicCounts = new Map<string, number>();
  for (const r of refs) {
    if (r.slot in counts) counts[r.slot] = (counts[r.slot] ?? 0) + 1;
    const topic = normalizeTopic(r.topic);
    topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
  }
  const duplicateTopics = [...topicCounts]
    .filter(([, n]) => n > 1)
    .map(([t]) => t)
    .sort();
  return { counts, duplicateTopics };
}
