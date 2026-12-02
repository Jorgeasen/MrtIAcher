import { describe, expect, it } from 'vitest';
import type { FsrsState, ReviewLog, VocabCard } from '../domain/vocab/types';
import type { OwnWord, VocabRepository } from './vocab';

export function makeFsrs(overrides: Partial<FsrsState> = {}): FsrsState {
  return {
    due: 1000,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    state: 0,
    ...overrides,
  };
}

export function makeCard(overrides: Partial<VocabCard> & { id: string }): VocabCard {
  return {
    wordId: `word-${overrides.id}`,
    kind: 'recognise',
    source: 'deck',
    addedByUser: false,
    fsrs: makeFsrs(),
    createdAt: 100,
    ...overrides,
  };
}

export function makeLog(overrides: Partial<ReviewLog> & { id: string }): ReviewLog {
  return {
    cardId: 'c1',
    wordId: 'word-c1',
    kind: 'recognise',
    rating: 3,
    reviewedAt: 500,
    ...overrides,
  };
}

export function makeOwnWord(overrides: Partial<OwnWord> & { id: string }): OwnWord {
  return {
    level: 'B1',
    word: 'cosy',
    translation: 'acogedor',
    createdFrom: { activity: 'reading', taskId: 'b1-reading-matching-0001' },
    createdAt: 100,
    ...overrides,
  };
}

export function runVocabRepositoryContract(
  name: string,
  makeRepo: () => Promise<VocabRepository>,
): void {
  describe(`VocabRepository contract: ${name}`, () => {
    it('starts empty', async () => {
      const repo = await makeRepo();
      expect(await repo.listCards()).toEqual([]);
      expect(await repo.listOwnWords()).toEqual([]);
      expect(await repo.listLogs()).toEqual([]);
      expect(await repo.countIntroducedSince(0)).toBe(0);
    });

    it('saves cards (upsert by id) and lists them by id', async () => {
      const repo = await makeRepo();
      const b = makeCard({ id: 'b', addedByUser: true, introducedAt: 300 });
      const a = makeCard({
        id: 'a',
        kind: 'produce',
        source: 'own',
        fsrs: makeFsrs({ state: 2, stability: 8.5, learningSteps: 1, lastReview: 900 }),
      });
      await repo.saveCard(b);
      await repo.saveCard(a);
      expect(await repo.listCards()).toEqual([a, b]);
      const moved = { ...a, fsrs: makeFsrs({ due: 5000, reps: 1 }) };
      await repo.saveCard(moved);
      expect(await repo.listCards()).toEqual([moved, b]);
    });

    it('returns copies, not live objects', async () => {
      const repo = await makeRepo();
      const card = makeCard({ id: 'a' });
      await repo.saveCard(card);
      card.fsrs.due = 1;
      const [stored] = await repo.listCards();
      expect(stored?.fsrs.due).toBe(1000);
      stored!.fsrs.due = 2;
      expect((await repo.listCards())[0]?.fsrs.due).toBe(1000);
    });

    it('rejects invalid cards, logs and own words without storing them', async () => {
      const repo = await makeRepo();
      await expect(
        repo.saveCard(makeCard({ id: 'a', fsrs: makeFsrs({ stability: Number.NaN }) })),
      ).rejects.toThrow();
      await expect(
        repo.review(makeCard({ id: 'a' }), makeLog({ id: 'l1', rating: 5 as 3 })),
      ).rejects.toThrow();
      await expect(
        repo.saveOwnWord({ ...makeOwnWord({ id: 'own-w' }), level: 'C1' as 'B1' }),
      ).rejects.toThrow();
      expect(await repo.listCards()).toEqual([]);
      expect(await repo.listLogs()).toEqual([]);
      expect(await repo.listOwnWords()).toEqual([]);
    });

    it('review saves the card and its log together', async () => {
      const repo = await makeRepo();
      const card = makeCard({ id: 'c1', fsrs: makeFsrs({ due: 9000, reps: 1, state: 1 }) });
      const log = makeLog({ id: 'l1', elapsedMs: 2500 });
      await repo.review(card, log);
      expect(await repo.listCards()).toEqual([card]);
      expect(await repo.listLogs()).toEqual([log]);
    });

    it('review stores neither the card nor the log when the log cannot be written', async () => {
      const repo = await makeRepo();
      const first = makeCard({ id: 'c1', fsrs: makeFsrs({ reps: 1 }) });
      await repo.review(first, makeLog({ id: 'l1' }));
      const second = makeCard({ id: 'c1', fsrs: makeFsrs({ reps: 2 }) });
      // Same log id: logs are append-only, so the write fails and the card must not change.
      await expect(repo.review(second, makeLog({ id: 'l1', rating: 1 }))).rejects.toThrow();
      expect(await repo.listCards()).toEqual([first]);
      expect((await repo.listLogs()).map((l) => l.rating)).toEqual([3]);
    });

    it('countIntroducedSince counts only cards introduced by the session since then', async () => {
      const repo = await makeRepo();
      await repo.saveCard(makeCard({ id: 'old', introducedAt: 999 }));
      await repo.saveCard(makeCard({ id: 'today', introducedAt: 1000 }));
      await repo.saveCard(makeCard({ id: 'later', introducedAt: 5000 }));
      await repo.saveCard(makeCard({ id: 'never' }));
      await repo.saveCard(makeCard({ id: 'mine', addedByUser: true, introducedAt: 2000 }));
      expect(await repo.countIntroducedSince(1000)).toBe(2);
    });

    it('listLogs filters by reviewedAt and is oldest first', async () => {
      const repo = await makeRepo();
      await repo.review(makeCard({ id: 'c1' }), makeLog({ id: 'l3', reviewedAt: 300 }));
      await repo.review(makeCard({ id: 'c1' }), makeLog({ id: 'l1', reviewedAt: 100 }));
      await repo.review(makeCard({ id: 'c1' }), makeLog({ id: 'l2', reviewedAt: 200 }));
      expect((await repo.listLogs()).map((l) => l.id)).toEqual(['l1', 'l2', 'l3']);
      expect((await repo.listLogs(200)).map((l) => l.id)).toEqual(['l2', 'l3']);
    });

    it('saves own words (upsert) and lists them oldest first', async () => {
      const repo = await makeRepo();
      const late = makeOwnWord({ id: 'own-w2', createdAt: 200 });
      const early = makeOwnWord({
        id: 'own-w1',
        level: 'B2',
        word: 'thrive',
        translation: 'prosperar',
        definition: 'to grow well',
        example: 'Plants thrive here.',
        answer: 'thrive',
        createdFrom: { activity: 'listening', taskId: 'b2-listening-sentence-completion-0003' },
        createdAt: 100,
      });
      await repo.saveOwnWord(late);
      await repo.saveOwnWord(early);
      expect(await repo.listOwnWords()).toEqual([early, late]);
      const edited = { ...late, translation: 'cómodo' };
      await repo.saveOwnWord(edited);
      expect(await repo.listOwnWords()).toEqual([early, edited]);
    });

    it('deleteOwnWord removes the word, its own cards and their logs only', async () => {
      const repo = await makeRepo();
      await repo.saveOwnWord(makeOwnWord({ id: 'own-w1' }));
      await repo.saveOwnWord(makeOwnWord({ id: 'own-w2' }));
      const keepCard = makeCard({ id: 'k', wordId: 'own-w2', source: 'own' });
      const keepLog = makeLog({ id: 'lk', cardId: 'k', wordId: 'own-w2' });
      // A deck card that (wrongly) shares the wordId must survive with its history.
      const deckCard = makeCard({ id: 'd', wordId: 'own-w1', source: 'deck' });
      const deckLog = makeLog({ id: 'ld', cardId: 'd', wordId: 'own-w1' });
      await repo.review(
        makeCard({ id: 'r', wordId: 'own-w1', source: 'own' }),
        makeLog({ id: 'l1', cardId: 'r', wordId: 'own-w1' }),
      );
      await repo.saveCard(makeCard({ id: 'p', wordId: 'own-w1', kind: 'produce', source: 'own' }));
      await repo.review(keepCard, keepLog);
      await repo.review(deckCard, deckLog);
      await repo.deleteOwnWord('own-w1');
      expect((await repo.listOwnWords()).map((w) => w.id)).toEqual(['own-w2']);
      expect(await repo.listCards()).toEqual([deckCard, keepCard]);
      expect((await repo.listLogs()).map((l) => l.id).sort()).toEqual(['ld', 'lk']);
      await repo.deleteOwnWord('own-missing');
    });

    it('deleteOwnWord ignores ids that are not own-word ids', async () => {
      const repo = await makeRepo();
      const deckCard = makeCard({ id: 'd', wordId: 'b1-word-0001', source: 'deck' });
      const deckLog = makeLog({ id: 'ld', cardId: 'd', wordId: 'b1-word-0001' });
      await repo.review(deckCard, deckLog);
      await repo.deleteOwnWord('b1-word-0001');
      expect(await repo.listCards()).toEqual([deckCard]);
      expect(await repo.listLogs()).toEqual([deckLog]);
    });
  });
}
