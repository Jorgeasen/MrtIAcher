import type { Silence } from './silences';
import { countWords } from './wordCount';

/** Pauses at least this long count as long pauses. */
export const LONG_PAUSE_MS = 3000;

export interface SpeakingMetrics {
  words: number;
  durationMs: number;
  wordsPerMinute: number;
  /** Missing when there was no recording to measure the pauses in. */
  longPauses?: number;
  /** Lower case, without duplicates, in the order of the task's connector list. */
  connectorsUsed: string[];
  connectorsMissing: string[];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function usesConnector(transcript: string, connector: string): boolean {
  const words = connector.split(/\s+/u).filter(Boolean).map(escapeRegExp);
  if (words.length === 0) return false;
  // Whole words only; the words of a connector may be separated by any whitespace.
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${words.join('\\s+')}(?![\\p{L}\\p{N}])`, 'iu');
  return pattern.test(transcript);
}

/** Lower case, trimmed, without blanks or duplicates. */
function normalise(list: readonly string[]): string[] {
  return [...new Set(list.map((c) => c.trim().toLowerCase()))].filter(Boolean);
}

export function computeSpeakingMetrics(input: {
  transcript?: string;
  durationMs: number;
  /** The recording's silences; without a recording, long pauses are not measured. */
  silences?: readonly Silence[];
  connectors: readonly string[];
  /**
   * Connectors to suggest as missing; defaults to `connectors`. At B2 every connector up to the
   * level is credited as used, but only the level's own ones are suggested.
   */
  suggest?: readonly string[];
}): SpeakingMetrics {
  const transcript = input.transcript ?? '';
  const words = countWords(transcript);
  const wordsPerMinute = input.durationMs > 0 ? Math.round((words * 60_000) / input.durationMs) : 0;
  const longPauses = input.silences?.filter((s) => s.endMs - s.startMs >= LONG_PAUSE_MS).length;
  const connectors = normalise(input.connectors);
  const connectorsUsed = connectors.filter((c) => usesConnector(transcript, c));
  const connectorsMissing = normalise(input.suggest ?? input.connectors).filter(
    (c) => !usesConnector(transcript, c),
  );
  return {
    words,
    durationMs: input.durationMs,
    wordsPerMinute,
    ...(longPauses === undefined ? {} : { longPauses }),
    connectorsUsed,
    connectorsMissing,
  };
}
