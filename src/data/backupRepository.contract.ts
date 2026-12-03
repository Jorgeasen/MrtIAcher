import { describe, expect, it } from 'vitest';
import type { ReviewLog } from '../domain/vocab/types';
import { makeAttempt } from './attemptRepository.contract';
import type { BackupData, MergeSummary } from './backup/format';
import { makeMockExam } from './mockExamRepository.contract';
import type { Repositories } from './repositories';
import { sanitizeSettings } from './settings';
import { makeCard, makeFsrs, makeLog, makeOwnWord } from './vocabRepository.contract';

function zero(): MergeSummary['added'] {
  return { settings: 0, attempts: 0, mockExams: 0, vocabCards: 0, ownWords: 0, reviewLogs: 0 };
}

/** Local data on "this device", saved through the ordinary repositories. */
async function seed(repos: Repositories): Promise<void> {
  await repos.settings.update({
    uiLanguage: 'es',
    targetLevel: 'B1',
    vocab: { newPerDay: 15, activeTopics: { B1: ['food'] } },
  });
  await repos.attempts.save(
    makeAttempt({ id: 'a-local', status: 'in-progress', finishedAt: undefined }),
  );
  await repos.attempts.save(
    makeAttempt({ id: 'a-shared', status: 'in-progress', finishedAt: undefined }),
  );
  await repos.mockExams.save(makeMockExam({ id: 'm-local', startedAt: 1000 }));
  await repos.vocab.saveCard(makeCard({ id: 'c-local' }));
  await repos.vocab.saveOwnWord(makeOwnWord({ id: 'own-local' }));
  await repos.vocab.review(
    makeCard({ id: 'c-shared' }),
    makeLog({ id: 'l-local', cardId: 'c-shared' }),
  );
}

/** A file from "the other device". */
function incoming(): BackupData {
  return {
    settings: {
      ...sanitizeSettings(undefined),
      uiLanguage: 'en',
      targetLevel: 'B2',
      vocab: { newPerDay: 3, activeTopics: { B1: ['work'] } },
    },
    attempts: [
      makeAttempt({ id: 'a-shared', status: 'completed', finishedAt: 9000 }),
      makeAttempt({ id: 'a-remote' }),
    ],
    mockExams: [makeMockExam({ id: 'm-remote', startedAt: 5000 })],
    vocabCards: [
      makeCard({ id: 'c-shared', fsrs: makeFsrs({ lastReview: 800, reps: 3 }) }),
      makeCard({ id: 'c-remote' }),
    ],
    ownWords: [makeOwnWord({ id: 'own-remote', word: 'sleek' })],
    reviewLogs: [makeLog({ id: 'l-remote', cardId: 'c-shared' })],
  };
}

const ids = (rows: { id: string }[]) => rows.map((row) => row.id).sort();

export function runBackupRepositoryContract(
  name: string,
  makeRepos: () => Promise<Repositories>,
): void {
  describe(`BackupRepository contract: ${name}`, () => {
    it('exports everything stored, without recordings', async () => {
      const repos = await makeRepos();
      await seed(repos);
      const data = await repos.backup.exportData();
      expect(Object.keys(data).sort()).toEqual(
        ['attempts', 'mockExams', 'ownWords', 'reviewLogs', 'settings', 'vocabCards'].sort(),
      );
      expect(data.settings).toEqual(await repos.settings.get());
      expect(ids(data.attempts)).toEqual(['a-local', 'a-shared']);
      expect(data.mockExams).toEqual([makeMockExam({ id: 'm-local', startedAt: 1000 })]);
      expect(ids(data.vocabCards)).toEqual(['c-local', 'c-shared']);
      expect(data.ownWords).toEqual([makeOwnWord({ id: 'own-local' })]);
      expect(data.reviewLogs).toEqual([makeLog({ id: 'l-local', cardId: 'c-shared' })]);
    });

    it('imports by merging: adds, updates, keeps local rows and local settings', async () => {
      const repos = await makeRepos();
      await seed(repos);
      const summary = await repos.backup.importData(incoming());
      expect(summary.added).toEqual({
        ...zero(),
        attempts: 1,
        mockExams: 1,
        vocabCards: 1,
        ownWords: 1,
        reviewLogs: 1,
      });
      // a-shared completed, c-shared reviewed later, topics joined; m-local closed (two open).
      expect(summary.updated).toEqual({
        ...zero(),
        settings: 1,
        attempts: 1,
        vocabCards: 1,
        mockExams: 1,
      });
      expect((await repos.attempts.get('a-shared'))?.status).toBe('completed');
      expect(await repos.attempts.get('a-local')).toBeDefined();
      expect(await repos.attempts.get('a-remote')).toBeDefined();
      const settings = await repos.settings.get();
      expect(settings.uiLanguage).toBe('es');
      expect(settings.targetLevel).toBe('B1');
      expect(settings.vocab).toEqual({ newPerDay: 15, activeTopics: { B1: ['food', 'work'] } });
      expect((await repos.mockExams.getOpen())?.id).toBe('m-remote');
      expect((await repos.mockExams.get('m-local'))?.status).toBe('abandoned');
      const cards = await repos.vocab.listCards();
      expect(ids(cards)).toEqual(['c-local', 'c-remote', 'c-shared']);
      expect(cards.find((c) => c.id === 'c-shared')?.fsrs.reps).toBe(3);
      expect(ids(await repos.vocab.listOwnWords())).toEqual(['own-local', 'own-remote']);
      expect(ids(await repos.vocab.listLogs())).toEqual(['l-local', 'l-remote']);
    });

    it('importing the same file again changes nothing and reports 0/0', async () => {
      const repos = await makeRepos();
      await seed(repos);
      await repos.backup.importData(incoming());
      const after = await repos.backup.exportData();
      const again = await repos.backup.importData(incoming());
      expect(again).toEqual({ added: zero(), updated: zero(), closedLocalMocks: [] });
      expect(await repos.backup.exportData()).toEqual(after);
      // Re-importing this device's own export is a no-op too.
      expect(await repos.backup.importData(after)).toEqual({
        added: zero(),
        updated: zero(),
        closedLocalMocks: [],
      });
    });

    it('if a write fails, nothing changes', async () => {
      const repos = await makeRepos();
      await seed(repos);
      const before = await repos.backup.exportData();
      // The corrupt log is in the last table written, after valid new rows in every other table.
      const broken: BackupData = {
        ...incoming(),
        reviewLogs: [{ ...makeLog({ id: 'l-bad' }), rating: 9 } as unknown as ReviewLog],
      };
      await expect(repos.backup.importData(broken)).rejects.toThrow();
      expect(await repos.backup.exportData()).toEqual(before);
      expect(await repos.attempts.get('a-remote')).toBeUndefined();
      expect((await repos.settings.get()).vocab.activeTopics).toEqual({ B1: ['food'] });
    });

    it('imports into an empty device', async () => {
      const repos = await makeRepos();
      const summary = await repos.backup.importData(incoming());
      expect(summary.added).toEqual({
        ...zero(),
        attempts: 2,
        mockExams: 1,
        vocabCards: 2,
        ownWords: 1,
        reviewLogs: 1,
      });
      const data = await repos.backup.exportData();
      expect(ids(data.attempts)).toEqual(['a-remote', 'a-shared']);
      expect(data.settings.vocab.activeTopics).toEqual({ B1: ['work'] });
    });
  });
}
