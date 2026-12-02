/** A stretch of the recording below the volume threshold. */
export interface Silence {
  startMs: number;
  endMs: number;
}

/**
 * Stretches where consecutive samples stay below `threshold` for at least `minMs`.
 * A stretch starts at its first quiet sample and ends at the next loud sample
 * (or at the last sample when the recording ends in silence). Samples must be in time order.
 */
export function detectSilences(
  samples: readonly { tMs: number; rms: number }[],
  threshold: number,
  minMs = 3000,
): Silence[] {
  const silences: Silence[] = [];
  let start: number | undefined;
  const close = (endMs: number) => {
    if (start !== undefined && endMs - start >= minMs) silences.push({ startMs: start, endMs });
    start = undefined;
  };
  for (const { tMs, rms } of samples) {
    if (rms < threshold) start ??= tMs;
    else close(tMs);
  }
  const last = samples.at(-1);
  if (last) close(last.tMs);
  return silences;
}
