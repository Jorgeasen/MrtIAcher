export type GreetingKey = 'morning' | 'afternoon' | 'evening';

/** Greeting for a local hour (0-23): morning from 6 to 14, afternoon from 14 to 21, evening otherwise. */
export function greetingKey(hour: number): GreetingKey {
  if (hour >= 6 && hour < 14) return 'morning';
  if (hour >= 14 && hour < 21) return 'afternoon';
  return 'evening';
}

const DAY_MS = 86_400_000;

/**
 * Local calendar days from `now` to the ISO date `YYYY-MM-DD`: 0 on the day itself, null when the
 * date has passed or is not a valid date. Both days are compared as UTC midnights, so a clock change
 * between them never shifts the count.
 */
export function daysUntil(isoDate: string, now: Date): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const target = new Date(Date.UTC(year, month - 1, day));
  if (
    target.getUTCFullYear() !== year ||
    target.getUTCMonth() !== month - 1 ||
    target.getUTCDate() !== day
  ) {
    return null;
  }
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((target.getTime() - today) / DAY_MS);
  return days >= 0 ? days : null;
}
