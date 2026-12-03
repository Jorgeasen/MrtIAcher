/** Canonical form of a topic key: trimmed, lower-case, hyphens read as spaces ("Free-time" = "free time"). */
export function normalizeTopic(topic: string): string {
  return topic.trim().replace(/-/g, ' ').replace(/\s+/g, ' ').toLowerCase();
}
