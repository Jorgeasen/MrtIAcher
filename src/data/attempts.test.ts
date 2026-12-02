import { describe, expect, it } from 'vitest';
import { sanitizeAttempt } from './attempts';
import { makeAttempt } from './attemptRepository.contract';

describe('sanitizeAttempt', () => {
  it('accepts a valid attempt', () => {
    const attempt = makeAttempt({ id: 'a' });
    expect(sanitizeAttempt(attempt)).toEqual(attempt);
  });

  it('rejects corrupt rows', () => {
    const base = makeAttempt({ id: 'a' });
    expect(sanitizeAttempt(null)).toBeUndefined();
    expect(sanitizeAttempt('x')).toBeUndefined();
    expect(sanitizeAttempt({ id: 'a' })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, status: 'weird' })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, level: 'C1' })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, tasks: 'no' })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, startedAt: 'now' })).toBeUndefined();
  });

  it('accepts a writing attempt with text, medium and grading', () => {
    const attempt = makeAttempt({
      id: 'w',
      activity: 'writing',
      tasks: [
        {
          taskId: 'b1-writing-email-0001',
          answers: {},
          plays: 0,
          text: 'Hi Sam',
          medium: 'typed',
          grading: {
            status: 'graded',
            marks: { 'task-fulfilment': 7, accuracy: 6.5 },
            feedback: 'Good',
            source: 'parsed',
            gradedAt: 5,
          },
        },
      ],
    });
    expect(sanitizeAttempt(attempt)).toEqual(attempt);
  });

  it('rejects invalid writing fields', () => {
    const withTask = (extra: Record<string, unknown>) =>
      ({
        ...makeAttempt({ id: 'w', activity: 'writing' }),
        tasks: [{ taskId: 't', answers: {}, plays: 0, ...extra }],
      }) as unknown;
    const graded = (grading: Record<string, unknown>) => withTask({ grading });
    expect(sanitizeAttempt(withTask({ medium: 'pen' }))).toBeUndefined();
    expect(sanitizeAttempt(withTask({ text: 5 }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ status: 'done', marks: {} }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ status: 'graded', marks: { accuracy: 6 } }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ status: 'graded', marks: { Corrección: 5 } }))).toBeUndefined();
    expect(
      sanitizeAttempt(graded({ status: 'graded', marks: {}, feedback: 'x'.repeat(20_001) })),
    ).toBeUndefined();
    expect(
      sanitizeAttempt(graded({ status: 'graded', marks: {}, feedback: 'x'.repeat(20_000) })),
    ).toBeDefined();
  });

  it('reads an M3-shaped reading attempt back identical', () => {
    const m3 = {
      id: 'r',
      mode: 'section',
      level: 'B2',
      activity: 'reading',
      status: 'completed',
      startedAt: 1,
      finishedAt: 2,
      sectionMark: 6.5,
      tasks: [{ taskId: 'b2-reading-matching-0001', answers: { q1: 'A' }, plays: 0 }],
    };
    expect(sanitizeAttempt(m3)).toEqual(m3);
  });
  it('accepts a speaking attempt with recording, transcript, metrics, notes and suggestions', () => {
    const attempt = makeAttempt({
      id: 's',
      activity: 'speaking',
      tasks: [
        {
          taskId: 'b1-speaking-monologue-0001',
          answers: {},
          plays: 0,
          recordingId: 'rec-1',
          transcript: 'First of all I think',
          metrics: {
            words: 5,
            durationMs: 60_000,
            wordsPerMinute: 5,
            longPauses: 1,
            connectorsUsed: ['first of all'],
            connectorsMissing: ['because'],
          },
          notes: 'Speak slower',
          grading: {
            status: 'graded',
            marks: { 'phonological-control': 6.5, interaction: 7 },
            selfAssessed: ['phonological-control'],
            suggested: { interaction: 8 },
            source: 'manual',
            gradedAt: 9,
          },
        },
      ],
    });
    expect(sanitizeAttempt(attempt)).toEqual(attempt);
  });

  it('rejects invalid speaking fields', () => {
    const withTask = (extra: Record<string, unknown>) =>
      ({
        ...makeAttempt({ id: 's', activity: 'speaking' }),
        tasks: [{ taskId: 't', answers: {}, plays: 0, ...extra }],
      }) as unknown;
    const graded = (extra: Record<string, unknown>) =>
      withTask({ grading: { status: 'graded', marks: {}, ...extra } });
    const metrics = {
      words: 1,
      durationMs: 1000,
      wordsPerMinute: 60,
      longPauses: 0,
      connectorsUsed: [],
      connectorsMissing: [],
    };
    expect(sanitizeAttempt(graded({ selfAssessed: ['pronunciation'] }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ selfAssessed: 'accuracy' }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ suggested: { accuracy: 6 } }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ suggested: { fluency: 5 } }))).toBeUndefined();
    expect(sanitizeAttempt(graded({ gradedAt: Number.NaN }))).toBeUndefined();
    expect(sanitizeAttempt(withTask({ recordingId: 3 }))).toBeUndefined();
    expect(sanitizeAttempt(withTask({ transcript: [] }))).toBeUndefined();
    expect(sanitizeAttempt(withTask({ notes: false }))).toBeUndefined();
    expect(sanitizeAttempt(withTask({ metrics: { ...metrics, words: '1' } }))).toBeUndefined();
    expect(
      sanitizeAttempt(withTask({ metrics: { ...metrics, durationMs: Number.NaN } })),
    ).toBeUndefined();
    expect(
      sanitizeAttempt(withTask({ metrics: { ...metrics, connectorsUsed: [1] } })),
    ).toBeUndefined();
    expect(sanitizeAttempt(withTask({ metrics: 'fast' }))).toBeUndefined();
    for (const key of ['words', 'durationMs', 'wordsPerMinute', 'longPauses']) {
      expect(sanitizeAttempt(withTask({ metrics: { ...metrics, [key]: -1 } }))).toBeUndefined();
      expect(
        sanitizeAttempt(withTask({ metrics: { ...metrics, [key]: Number.POSITIVE_INFINITY } })),
      ).toBeUndefined();
    }
    expect(sanitizeAttempt(withTask({ metrics: { ...metrics, words: 0 } }))).toBeDefined();
    expect(sanitizeAttempt(withTask({ metrics }))).toBeDefined();
    // Without a recording the long pauses are not measured.
    expect(
      sanitizeAttempt(withTask({ metrics: { ...metrics, longPauses: undefined } })),
    ).toBeDefined();
  });

  it('rejects non-finite numbers in attempts and tasks', () => {
    const base = makeAttempt({ id: 'a' });
    expect(sanitizeAttempt({ ...base, startedAt: Number.NaN })).toBeUndefined();
    expect(sanitizeAttempt({ ...base, finishedAt: Number.POSITIVE_INFINITY })).toBeUndefined();
    expect(
      sanitizeAttempt({ ...base, tasks: [{ taskId: 't', answers: {}, plays: Number.NaN }] }),
    ).toBeUndefined();
  });

  it('reads an M4-shaped writing attempt back identical', () => {
    const m4 = {
      id: 'w4',
      mode: 'section',
      level: 'B1',
      activity: 'writing',
      status: 'completed',
      startedAt: 1,
      finishedAt: 2,
      sectionMark: 7.5,
      tasks: [
        {
          taskId: 'b1-writing-email-0001',
          answers: {},
          plays: 0,
          text: 'Dear Sam',
          medium: 'paper',
          grading: {
            status: 'graded',
            marks: { 'task-fulfilment': 8, organisation: 7, range: 6.5, accuracy: 9 },
            feedback: 'Well done',
            source: 'manual',
            gradedAt: 3,
          },
        },
      ],
    };
    expect(sanitizeAttempt(m4)).toEqual(m4);
  });
});
