import { describe, expect, it } from 'vitest';
import type { Attempt } from '../../data/attempts';
import { makeAttempt } from '../../data/attemptRepository.contract';
import type { BackupData, MergeSummary } from '../../data/backup/format';
import { makeMockExam } from '../../data/mockExamRepository.contract';
import { sanitizeSettings, type Settings } from '../../data/settings';
import { makeCard, makeFsrs, makeLog, makeOwnWord } from '../../data/vocabRepository.contract';
import { mergeBackup } from './merge';

function settings(overrides: Partial<Settings> = {}): Settings {
  return { ...sanitizeSettings(undefined), ...overrides };
}

function data(overrides: Partial<BackupData> = {}): BackupData {
  return {
    settings: settings(),
    attempts: [],
    mockExams: [],
    vocabCards: [],
    ownWords: [],
    reviewLogs: [],
    ...overrides,
  };
}

function counts(partial: Partial<MergeSummary['added']> = {}): MergeSummary['added'] {
  return {
    settings: 0,
    attempts: 0,
    mockExams: 0,
    vocabCards: 0,
    ownWords: 0,
    reviewLogs: 0,
    ...partial,
  };
}

function graded(attempt: Attempt, gradedAt: number): Attempt {
  return {
    ...attempt,
    tasks: attempt.tasks.map((task) => ({
      ...task,
      grading: { status: 'graded', marks: {}, gradedAt },
    })),
  };
}

describe('mergeBackup: attempts', () => {
  it('adds attempts that only exist in the file and keeps local-only ones', () => {
    const local = data({ attempts: [makeAttempt({ id: 'pc' })] });
    const incoming = data({ attempts: [makeAttempt({ id: 'phone' })] });
    const { merged, summary } = mergeBackup(local, incoming);
    expect(merged.attempts.map((a) => a.id).sort()).toEqual(['pc', 'phone']);
    expect(summary.added).toEqual(counts({ attempts: 1 }));
    expect(summary.updated).toEqual(counts());
  });

  it('a completed attempt beats an in-progress one (both ways)', () => {
    const open = makeAttempt({ id: 'a', status: 'in-progress', finishedAt: undefined });
    const done = makeAttempt({ id: 'a', status: 'completed', finishedAt: 5000 });
    const pulled = mergeBackup(data({ attempts: [open] }), data({ attempts: [done] }));
    expect(pulled.merged.attempts).toEqual([done]);
    expect(pulled.summary.updated).toEqual(counts({ attempts: 1 }));
    const kept = mergeBackup(data({ attempts: [done] }), data({ attempts: [open] }));
    expect(kept.merged.attempts).toEqual([done]);
    expect(kept.summary.updated).toEqual(counts());
  });

  it('an abandoned attempt beats an in-progress one, and a completed one beats it', () => {
    const open = makeAttempt({ id: 'a', status: 'in-progress', finishedAt: undefined });
    const gone = makeAttempt({ id: 'a', status: 'abandoned', finishedAt: 3000 });
    const done = makeAttempt({ id: 'a', status: 'completed', finishedAt: 2000 });
    expect(
      mergeBackup(data({ attempts: [open] }), data({ attempts: [gone] })).merged.attempts,
    ).toEqual([gone]);
    expect(
      mergeBackup(data({ attempts: [gone] }), data({ attempts: [open] })).merged.attempts,
    ).toEqual([gone]);
    expect(
      mergeBackup(data({ attempts: [gone] }), data({ attempts: [done] })).merged.attempts,
    ).toEqual([done]);
  });

  it('with the same status, the one graded later wins, then the one finished later', () => {
    const base = makeAttempt({ id: 'a', activity: 'writing', finishedAt: 2000 });
    const early = graded(base, 10_000);
    const late = graded(base, 20_000);
    expect(
      mergeBackup(data({ attempts: [early] }), data({ attempts: [late] })).merged.attempts,
    ).toEqual([late]);
    expect(
      mergeBackup(data({ attempts: [late] }), data({ attempts: [early] })).merged.attempts,
    ).toEqual([late]);
    // Graded beats not graded yet.
    expect(
      mergeBackup(data({ attempts: [base] }), data({ attempts: [early] })).merged.attempts,
    ).toEqual([early]);
    const finishedLater = { ...base, finishedAt: 3000, sectionMark: 7 };
    expect(
      mergeBackup(data({ attempts: [base] }), data({ attempts: [finishedLater] })).merged.attempts,
    ).toEqual([finishedLater]);
  });

  it('on a full tie keeps the local attempt and counts nothing', () => {
    const local = makeAttempt({ id: 'a', status: 'in-progress', finishedAt: undefined });
    const other = { ...local, tasks: [{ taskId: 't', answers: { q1: 'B' }, plays: 1 }] };
    const { merged, summary } = mergeBackup(
      data({ attempts: [local] }),
      data({ attempts: [other] }),
    );
    expect(merged.attempts).toEqual([local]);
    expect(summary).toEqual({ added: counts(), updated: counts(), closedLocalMocks: [] });
  });
});

describe('mergeBackup: mock exams', () => {
  it('the more advanced mock exam wins; at equal status the later finishedAt/startedAt', () => {
    const written = makeMockExam({ id: 'm', status: 'written', current: 1 });
    const pending = makeMockExam({ id: 'm', status: 'oral-pending', current: 3 });
    const done = makeMockExam({ id: 'm', status: 'completed', current: 3, finishedAt: 9000 });
    const gone = makeMockExam({ id: 'm', status: 'abandoned', current: 1, finishedAt: 8000 });
    const pick = (a: typeof written, b: typeof written) =>
      mergeBackup(data({ mockExams: [a] }), data({ mockExams: [b] })).merged.mockExams;
    expect(pick(written, pending)).toEqual([pending]);
    expect(pick(pending, written)).toEqual([pending]);
    expect(pick(pending, gone)).toEqual([gone]);
    expect(pick(gone, done)).toEqual([done]);
    expect(pick(done, gone)).toEqual([done]);
    const laterDone = { ...done, finishedAt: 9500 };
    expect(pick(done, laterDone)).toEqual([laterDone]);
  });

  it('keeps at most one open mock exam: the newest stays open, the others are abandoned', () => {
    const older = makeMockExam({ id: 'pc', status: 'written', current: 1, startedAt: 1000 });
    const newer = makeMockExam({
      id: 'phone',
      status: 'oral-pending',
      current: 3,
      startedAt: 5000,
    });
    const step = makeAttempt({
      id: 'pc-listening',
      activity: 'listening',
      status: 'in-progress',
      finishedAt: undefined,
      mockExamId: 'pc',
    });
    const { merged, summary } = mergeBackup(
      data({ mockExams: [older], attempts: [step] }),
      data({ mockExams: [newer] }),
    );
    const byId = Object.fromEntries(merged.mockExams.map((m) => [m.id, m.status]));
    expect(byId).toEqual({ pc: 'abandoned', phone: 'oral-pending' });
    // The section in progress of the closed mock exam is abandoned too.
    expect(merged.attempts).toEqual([{ ...step, status: 'abandoned' }]);
    expect(summary.added).toEqual(counts({ mockExams: 1 }));
    expect(summary.updated).toEqual(counts({ mockExams: 1, attempts: 1 }));
    // The local open mock exam that was closed is reported, so the user can be warned.
    expect(summary.closedLocalMocks).toEqual(['pc']);
  });

  it('does not report a closed mock exam that was only open in the file', () => {
    const local = makeMockExam({ id: 'phone', status: 'written', startedAt: 5000 });
    const incoming = makeMockExam({ id: 'pc', status: 'written', startedAt: 1000 });
    const { merged, summary } = mergeBackup(
      data({ mockExams: [local] }),
      data({ mockExams: [incoming] }),
    );
    expect(Object.fromEntries(merged.mockExams.map((m) => [m.id, m.status]))).toEqual({
      phone: 'written',
      pc: 'abandoned',
    });
    expect(summary.closedLocalMocks).toEqual([]);
  });
});

describe('mergeBackup: loose attempts in progress', () => {
  const open = (
    id: string,
    activity: Attempt['activity'],
    startedAt: number,
    mockExamId?: string,
  ) =>
    makeAttempt({
      id,
      activity,
      status: 'in-progress',
      startedAt,
      finishedAt: undefined,
      ...(mockExamId ? { mockExamId } : {}),
    });
  const statuses = (attempts: Attempt[]) =>
    Object.fromEntries(attempts.map((a) => [a.id, a.status]));

  it('keeps the local one per activity and abandons the others', () => {
    const local = data({ attempts: [open('pc-r', 'reading', 1000)] });
    const incoming = data({
      attempts: [
        open('phone-r', 'reading', 5000),
        open('phone-l', 'listening', 5000),
        open('mock-r', 'reading', 6000, 'm1'),
      ],
    });
    const first = mergeBackup(local, incoming);
    expect(statuses(first.merged.attempts)).toEqual({
      'pc-r': 'in-progress',
      'phone-r': 'abandoned',
      'phone-l': 'in-progress',
      // a step of a mock exam is not a loose attempt
      'mock-r': 'in-progress',
    });
    const reread = JSON.parse(JSON.stringify(first.merged)) as BackupData;
    const second = mergeBackup(reread, incoming);
    expect(second.merged).toEqual(first.merged);
    expect(second.summary.added).toEqual(counts());
    expect(second.summary.updated).toEqual(counts());
  });

  it('keeps the newest when none of them is local', () => {
    const incoming = data({
      attempts: [
        open('a', 'writing', 1000),
        open('b', 'writing', 3000),
        open('c', 'writing', 2000),
      ],
    });
    const { merged } = mergeBackup(data(), incoming);
    expect(statuses(merged.attempts)).toEqual({ a: 'abandoned', b: 'in-progress', c: 'abandoned' });
  });
});

describe('mergeBackup: vocabulary', () => {
  it('the card reviewed more recently wins, then the one with more reps', () => {
    const old = makeCard({ id: 'c', fsrs: makeFsrs({ lastReview: 100, reps: 1 }) });
    const recent = makeCard({ id: 'c', fsrs: makeFsrs({ lastReview: 200, reps: 1 }) });
    const never = makeCard({ id: 'c' });
    const pick = (a: typeof old, b: typeof old) =>
      mergeBackup(data({ vocabCards: [a] }), data({ vocabCards: [b] })).merged.vocabCards;
    expect(pick(old, recent)).toEqual([recent]);
    expect(pick(recent, old)).toEqual([recent]);
    expect(pick(never, old)).toEqual([old]);
    const moreReps = makeCard({ id: 'c', fsrs: makeFsrs({ lastReview: 100, reps: 2 }) });
    expect(pick(old, moreReps)).toEqual([moreReps]);
  });

  it('own words: the most recently created version wins', () => {
    const first = makeOwnWord({ id: 'own-1', translation: 'acogedor', createdAt: 100 });
    const edited = makeOwnWord({ id: 'own-1', translation: 'cómodo', createdAt: 200 });
    const pick = (a: typeof first, b: typeof first) =>
      mergeBackup(data({ ownWords: [a] }), data({ ownWords: [b] })).merged.ownWords;
    expect(pick(first, edited)).toEqual([edited]);
    expect(pick(edited, first)).toEqual([edited]);
  });

  it('review history is the union by id, without duplicates', () => {
    const shared = makeLog({ id: 'l1' });
    const { merged, summary } = mergeBackup(
      data({ reviewLogs: [shared, makeLog({ id: 'l2' })] }),
      data({ reviewLogs: [{ ...shared }, makeLog({ id: 'l3' })] }),
    );
    expect(merged.reviewLogs.map((l) => l.id).sort()).toEqual(['l1', 'l2', 'l3']);
    expect(summary.added).toEqual(counts({ reviewLogs: 1 }));
  });
});

describe('mergeBackup: settings', () => {
  it('keeps the local settings and joins the active topics per level', () => {
    const local = settings({
      uiLanguage: 'es',
      targetLevel: 'B2',
      transcription: true,
      speakingCapture: 'both',
      vocab: { newPerDay: 20, activeTopics: { B1: ['food', 'travel'] } },
    });
    const incoming = settings({
      uiLanguage: 'en',
      targetLevel: 'B1',
      transcription: false,
      speakingCapture: 'record',
      vocab: { newPerDay: 5, activeTopics: { B1: ['travel', 'work'], B2: ['science'] } },
    });
    const { merged, summary } = mergeBackup(
      data({ settings: local }),
      data({ settings: incoming }),
    );
    expect(merged.settings).toEqual({
      ...local,
      vocab: { newPerDay: 20, activeTopics: { B1: ['food', 'travel', 'work'], B2: ['science'] } },
    });
    expect(summary.updated).toEqual(counts({ settings: 1 }));
    const same = mergeBackup(data({ settings: local }), data({ settings: local }));
    expect(same.summary.updated).toEqual(counts());
  });
});

describe('mergeBackup: name and exam date', () => {
  const personal = { displayName: 'Jorge', examDate: '2027-02-10' };

  it('fills an empty device from the file and counts one updated setting', () => {
    const { merged, summary } = mergeBackup(data(), data({ settings: settings(personal) }));
    expect(merged.settings).toMatchObject(personal);
    expect(summary.updated).toEqual(counts({ settings: 1 }));
  });

  it('keeps the local values', () => {
    const local = settings({ displayName: 'Ana', examDate: '2027-06-01' });
    const { merged, summary } = mergeBackup(
      data({ settings: local }),
      data({ settings: settings(personal) }),
    );
    expect(merged.settings).toMatchObject({ displayName: 'Ana', examDate: '2027-06-01' });
    expect(summary.updated).toEqual(counts());
  });

  it('ignores invalid values in the file', () => {
    const bad = settings({ displayName: 'x'.repeat(41), examDate: '2027-02-30' });
    const { merged, summary } = mergeBackup(data(), data({ settings: bad }));
    expect(merged.settings.displayName).toBeUndefined();
    expect(merged.settings.examDate).toBeUndefined();
    expect(summary.updated).toEqual(counts());
  });
});

describe('mergeBackup: idempotent', () => {
  it('merging the result again with the same file changes nothing and counts 0/0', () => {
    const local = data({
      settings: settings({ vocab: { newPerDay: 10, activeTopics: { B1: ['food'] } } }),
      attempts: [
        makeAttempt({ id: 'a1', status: 'in-progress', finishedAt: undefined }),
        makeAttempt({ id: 'a2' }),
      ],
      mockExams: [makeMockExam({ id: 'm-pc', startedAt: 1000 })],
      vocabCards: [makeCard({ id: 'c1', fsrs: makeFsrs({ lastReview: 10, reps: 1 }) })],
      ownWords: [makeOwnWord({ id: 'own-1', createdAt: 5 })],
      reviewLogs: [makeLog({ id: 'l1' })],
    });
    const incoming = data({
      settings: settings({ vocab: { newPerDay: 3, activeTopics: { B1: ['work'], B2: ['art'] } } }),
      attempts: [
        makeAttempt({ id: 'a1', status: 'completed', finishedAt: 7000 }),
        makeAttempt({ id: 'a3', mockExamId: 'm-phone' }),
      ],
      mockExams: [makeMockExam({ id: 'm-phone', startedAt: 2000 })],
      vocabCards: [
        makeCard({ id: 'c1', fsrs: makeFsrs({ lastReview: 20, reps: 2 }) }),
        makeCard({ id: 'c2' }),
      ],
      ownWords: [makeOwnWord({ id: 'own-2', createdAt: 6 })],
      reviewLogs: [makeLog({ id: 'l1' }), makeLog({ id: 'l2' })],
    });
    const first = mergeBackup(local, incoming);
    expect(first.summary.added).toEqual(
      counts({ attempts: 1, mockExams: 1, vocabCards: 1, ownWords: 1, reviewLogs: 1 }),
    );
    expect(first.summary.updated).toEqual(
      counts({ settings: 1, attempts: 1, mockExams: 1, vocabCards: 1 }),
    );
    // Round trip through JSON, as a real file would (key order and copies differ).
    const reread = JSON.parse(JSON.stringify(first.merged)) as BackupData;
    const second = mergeBackup(reread, incoming);
    expect(second.merged).toEqual(first.merged);
    expect(second.summary).toEqual({ added: counts(), updated: counts(), closedLocalMocks: [] });
    // Importing your own export is a no-op too.
    expect(mergeBackup(local, structuredClone(local)).summary).toEqual({
      added: counts(),
      updated: counts(),
      closedLocalMocks: [],
    });
  });

  it('does not modify its inputs', () => {
    const local = data({ attempts: [makeAttempt({ id: 'a', status: 'in-progress' })] });
    const incoming = data({ attempts: [makeAttempt({ id: 'a' })] });
    const before = structuredClone({ local, incoming });
    mergeBackup(local, incoming);
    expect({ local, incoming }).toEqual(before);
  });
});
