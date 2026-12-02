import { describe, expect, it } from 'vitest';
import { computeSpeakingMetrics, LONG_PAUSE_MS } from './speakingMetrics';

const CONNECTORS = ['First of all', 'because', 'However', 'In conclusion'];
const SILENCES = [
  { startMs: 1000, endMs: 4500 },
  { startMs: 10_000, endMs: 11_000 },
  { startMs: 20_000, endMs: 23_000 },
];

describe('computeSpeakingMetrics', () => {
  it('counts words, words per minute, long pauses and connectors', () => {
    const opening = 'First of all I think, because BECAUSE first of all';
    const filler = Array.from({ length: 150 - 10 }, () => 'word').join(' ');
    const metrics = computeSpeakingMetrics({
      transcript: `${opening} ${filler}`,
      durationMs: 60_000,
      silences: SILENCES,
      connectors: CONNECTORS,
    });
    expect(LONG_PAUSE_MS).toBe(3000);
    expect(metrics).toEqual({
      words: 150,
      durationMs: 60_000,
      wordsPerMinute: 150,
      longPauses: 2,
      connectorsUsed: ['first of all', 'because'],
      connectorsMissing: ['however', 'in conclusion'],
    });
  });

  it('does not match a connector inside another word', () => {
    const metrics = computeSpeakingMetrics({
      transcript: 'The becauseway is closed',
      durationMs: 30_000,
      silences: [],
      connectors: ['because'],
    });
    expect(metrics.connectorsUsed).toEqual([]);
    expect(metrics.wordsPerMinute).toBe(8);
  });

  it('without a transcript has no words but still counts pauses', () => {
    expect(
      computeSpeakingMetrics({ durationMs: 60_000, silences: SILENCES, connectors: CONNECTORS }),
    ).toEqual({
      words: 0,
      durationMs: 60_000,
      wordsPerMinute: 0,
      longPauses: 2,
      connectorsUsed: [],
      connectorsMissing: ['first of all', 'because', 'however', 'in conclusion'],
    });
  });

  it('leaves long pauses out when there is no recording to measure them', () => {
    const metrics = computeSpeakingMetrics({
      transcript: 'hello there',
      durationMs: 60_000,
      connectors: [],
    });
    expect(metrics).not.toHaveProperty('longPauses');
    expect(metrics.words).toBe(2);
  });

  it('has zero words per minute for a zero duration', () => {
    expect(
      computeSpeakingMetrics({ transcript: 'hello', durationMs: 0, silences: [], connectors: [] })
        .wordsPerMinute,
    ).toBe(0);
  });
});
