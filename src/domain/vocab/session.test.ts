import { describe, expect, it } from 'vitest';
import { startOfLocalDay } from './answer';
import { newFsrsState } from './fsrs';
import { buildSession, type SessionInput } from './session';
import type { CardKind, FsrsState, VocabCard } from './types';

const NOW = Date.UTC(2026, 11, 2, 10, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const TODAY = startOfLocalDay(NOW);

/** A card already introduced (long ago) and in Review state, due at `due`. */
function reviewed(
  wordId: string,
  due: number,
  kind: CardKind = 'recognise',
  fsrs: Partial<FsrsState> = {},
  overrides: Partial<VocabCard> = {},
): VocabCard {
  return {
    id: `${wordId}:${kind}`,
    wordId,
    kind,
    source: 'deck',
    addedByUser: false,
    fsrs: {
      ...newFsrsState(NOW - 30 * DAY),
      due,
      state: 2,
      reps: 3,
      stability: 3,
      lastReview: due - 3 * DAY,
      ...fsrs,
    },
    createdAt: NOW - 30 * DAY,
    introducedAt: NOW - 30 * DAY,
    ...overrides,
  };
}

/** A card introduced today (rated, due tomorrow); counts against the limit unless user-added. */
function introducedToday(wordId: string, addedByUser = false): VocabCard {
  return reviewed(
    wordId,
    NOW + DAY,
    'recognise',
    {},
    { addedByUser, createdAt: TODAY, introducedAt: TODAY },
  );
}

/** A card created but never shown. */
function unseen(
  wordId: string,
  kind: CardKind = 'recognise',
  overrides: Partial<VocabCard> = {},
): VocabCard {
  return {
    id: `${wordId}:${kind}`,
    wordId,
    kind,
    source: 'deck',
    addedByUser: false,
    fsrs: newFsrsState(NOW - DAY),
    createdAt: NOW - DAY,
    ...overrides,
  };
}

/** A card the user added from an exercise and has not seen yet. */
function userAdded(wordId: string, createdAt = NOW - DAY, source: 'deck' | 'own' = 'deck') {
  return unseen(wordId, 'recognise', { addedByUser: true, source, createdAt });
}

function words(prefix: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => `${prefix}${String(i + 1)}`);
}

function input(overrides: Partial<SessionInput>): SessionInput {
  const cards = overrides.cards ?? [];
  const active = overrides.activeDeckWordIds ?? [];
  return {
    cards,
    activeDeckWordIds: active,
    validWordIds: overrides.validWordIds ?? new Set([...cards.map((c) => c.wordId), ...active]),
    noProduceWordIds: new Set<string>(),
    newPerDay: 10,
    now: NOW,
    ...overrides,
  };
}

describe('buildSession: due cards', () => {
  it('orders due cards from most to least overdue and skips future ones', () => {
    const cards = [
      reviewed('w1', NOW - DAY),
      reviewed('w2', NOW + DAY),
      reviewed('w3', NOW - 5 * DAY),
      reviewed('w4', NOW),
    ];
    const { due, fresh } = buildSession(input({ cards }));
    expect(due.map((c) => c.wordId)).toEqual(['w3', 'w1', 'w4']);
    expect(fresh).toEqual([]);
  });

  it('treats a card shown but never rated as due, not as new', () => {
    const card = { ...unseen('w1'), introducedAt: NOW - DAY };
    const { due, fresh } = buildSession(input({ cards: [card] }));
    expect(due).toEqual([card]);
    expect(fresh).toEqual([]);
  });
});

describe('buildSession: daily limit of new cards', () => {
  it('only lets in the remaining new cards of the day', () => {
    const cards = words('t', 8).map((w) => introducedToday(w));
    const { fresh } = buildSession(
      input({ cards, activeDeckWordIds: words('d', 5), newPerDay: 10 }),
    );
    expect(fresh).toEqual([
      { wordId: 'd1', kind: 'recognise', counted: true },
      { wordId: 'd2', kind: 'recognise', counted: true },
    ]);
  });

  it('does not count cards introduced before today', () => {
    const yesterday = words('y', 3).map((w) =>
      reviewed(w, NOW + DAY, 'recognise', {}, { introducedAt: TODAY - 1 }),
    );
    const { fresh } = buildSession(
      input({ cards: yesterday, activeDeckWordIds: words('d', 5), newPerDay: 3 }),
    );
    expect(fresh.map((f) => f.wordId)).toEqual(['d1', 'd2', 'd3']);
  });

  it('does not let user-added introductions of today reduce the limit', () => {
    const cards = [
      introducedToday('u1', true),
      introducedToday('u2', true),
      introducedToday('u3', true),
    ];
    const { fresh } = buildSession(
      input({ cards, activeDeckWordIds: words('d', 5), newPerDay: 3 }),
    );
    expect(fresh.map((f) => f.wordId)).toEqual(['d1', 'd2', 'd3']);
  });

  it('lets in no new deck words when the limit is used up', () => {
    const cards = words('t', 12).map((w) => introducedToday(w));
    const { fresh } = buildSession(
      input({ cards, activeDeckWordIds: words('d', 3), newPerDay: 10 }),
    );
    expect(fresh).toEqual([]);
  });

  it('floors newPerDay and treats invalid values as no new cards', () => {
    const active = words('d', 5);
    expect(buildSession(input({ activeDeckWordIds: active, newPerDay: 2.7 })).fresh).toHaveLength(
      2,
    );
    expect(buildSession(input({ activeDeckWordIds: active, newPerDay: Number.NaN })).fresh).toEqual(
      [],
    );
    expect(buildSession(input({ activeDeckWordIds: active, newPerDay: -3 })).fresh).toEqual([]);
  });

  it('skips deck words already introduced and reuses unseen existing cards', () => {
    const existing = unseen('d2');
    const cards = [reviewed('d1', NOW + DAY), existing];
    const { fresh } = buildSession(
      input({ cards, activeDeckWordIds: ['d1', 'd2', 'd3'], newPerDay: 2 }),
    );
    expect(fresh).toEqual([
      { wordId: 'd2', kind: 'recognise', counted: true, existing },
      { wordId: 'd3', kind: 'recognise', counted: true },
    ]);
  });

  it('puts unlocked produce cards before new deck words, inside the limit', () => {
    const strong = reviewed('w1', NOW + 10 * DAY, 'recognise', { stability: 8 });
    const weak = reviewed('w2', NOW + 2 * DAY, 'recognise', { stability: 5 });
    const { fresh } = buildSession(
      input({ cards: [strong, weak], activeDeckWordIds: ['d1', 'd2'], newPerDay: 2 }),
    );
    expect(fresh).toEqual([
      { wordId: 'w1', kind: 'produce', counted: true },
      { wordId: 'd1', kind: 'recognise', counted: true },
    ]);
  });

  it('orders unlocked produce cards by recognise introduction, then id', () => {
    const strong = { stability: 8 };
    const cards = [
      reviewed('wc', NOW + 9 * DAY, 'recognise', strong, { introducedAt: NOW - 20 * DAY }),
      reviewed('wb', NOW + 9 * DAY, 'recognise', strong, { introducedAt: NOW - 40 * DAY }),
      reviewed('wa', NOW + 9 * DAY, 'recognise', strong, { introducedAt: NOW - 20 * DAY }),
    ];
    const { fresh } = buildSession(input({ cards }));
    expect(fresh.map((f) => f.wordId)).toEqual(['wb', 'wa', 'wc']);
  });

  it('does not unlock produce for words that cannot have a produce card', () => {
    const strong = reviewed('own1', NOW + 10 * DAY, 'recognise', { stability: 8 });
    const { fresh } = buildSession(input({ cards: [strong], noProduceWordIds: new Set(['own1']) }));
    expect(fresh).toEqual([]);
  });

  it('reuses an unseen produce card instead of creating another', () => {
    const strong = reviewed('w1', NOW + 10 * DAY, 'recognise', { stability: 8 });
    const produce = unseen('w1', 'produce');
    const { fresh } = buildSession(input({ cards: [strong, produce] }));
    expect(fresh).toEqual([{ wordId: 'w1', kind: 'produce', counted: true, existing: produce }]);
  });
});

describe('buildSession: words added by the user', () => {
  it('always lets them in first, oldest first, without counting against the limit', () => {
    const own = userAdded('own1', NOW - DAY, 'own');
    const deckWord = userAdded('deckX', NOW - 2 * DAY);
    const used = words('t', 10).map((w) => introducedToday(w));
    const { fresh } = buildSession(
      input({ cards: [...used, own, deckWord], activeDeckWordIds: ['d1'], newPerDay: 10 }),
    );
    expect(fresh).toEqual([
      { wordId: 'deckX', kind: 'recognise', counted: false, existing: deckWord },
      { wordId: 'own1', kind: 'recognise', counted: false, existing: own },
    ]);
  });

  it('does not reintroduce a user-added word that was already introduced', () => {
    const card = reviewed('own1', NOW + DAY, 'recognise', {}, { addedByUser: true });
    const { fresh } = buildSession(input({ cards: [card] }));
    expect(fresh).toEqual([]);
  });
});

describe('buildSession: one kind per word', () => {
  it('never shows both kinds of a word in the same session', () => {
    const rec = reviewed('w1', NOW - DAY, 'recognise', { stability: 9 });
    const prod = reviewed('w1', NOW - 2 * DAY, 'produce');
    const other = reviewed('w2', NOW - 3 * DAY, 'recognise', { stability: 9 });
    const { due, fresh } = buildSession(input({ cards: [rec, prod, other] }));
    expect(due.map((c) => c.id)).toEqual(['w2:recognise', 'w1:produce']);
    // w2's produce card would be unlocked, but w2 is already in the session.
    expect(fresh).toEqual([]);
  });

  it('does not list a deck word twice when the user also added it', () => {
    const added = userAdded('d1');
    const { fresh } = buildSession(input({ cards: [added], activeDeckWordIds: ['d1', 'd2'] }));
    expect(fresh).toEqual([
      { wordId: 'd1', kind: 'recognise', counted: false, existing: added },
      { wordId: 'd2', kind: 'recognise', counted: true },
    ]);
  });
});

describe('buildSession: removed words', () => {
  it('leaves out cards of words no longer in any deck nor own', () => {
    const gone = reviewed('gone', NOW - DAY);
    const goneStrong = reviewed('gone2', NOW + DAY, 'recognise', { stability: 20 });
    const kept = reviewed('kept', NOW - DAY);
    const { due, fresh } = buildSession(
      input({
        cards: [gone, goneStrong, kept, userAdded('gone3')],
        validWordIds: new Set(['kept']),
      }),
    );
    expect(due.map((c) => c.wordId)).toEqual(['kept']);
    expect(fresh).toEqual([]);
  });
});
