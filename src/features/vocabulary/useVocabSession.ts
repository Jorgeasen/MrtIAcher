import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useVocabulary } from '../../content/VocabularyProvider';
import { useRepositories } from '../../data/RepositoryProvider';
import { isOwnWordId } from '../../data/vocab';
import { newFsrsState, reviewCard } from '../../domain/vocab/fsrs';
import { shouldUnlockProduce } from '../../domain/vocab/unlock';
import { buildSession } from '../../domain/vocab/session';
import type { Rating, VocabCard } from '../../domain/vocab/types';
import { ownWordsOf, sessionInputFor, wordIndex, type VocabWord } from './vocabData';

export interface SessionItem {
  card: VocabCard;
  word: VocabWord;
}

export interface VocabSession {
  status: 'loading' | 'ready' | 'error';
  /**
   * The queue: due cards first, then new ones; a card still (re)learning after a rating is
   * appended again at the end (see MAX_EXTRA_SHOWINGS). Progress is `index + 1 / items.length`
   * over this growing queue.
   */
  items: SessionItem[];
  /** Position of the current card; equals `items.length` when the session is over. */
  index: number;
  current: SessionItem | undefined;
  done: boolean;
  /** Ratings given so far, in order (one per showing). */
  ratings: Rating[];
  /** Distinct cards rated so far. */
  reviewedCards: number;
  saving: boolean;
  /** The last rating could not be saved: the card stays so the learner can rate it again. */
  saveError: boolean;
  rate: (rating: Rating) => Promise<void>;
  /** After an error (the cards or the decks could not be read): try again. */
  retry: () => void;
}

/**
 * Extra showings of one card in a session while FSRS keeps it in Learning or Relearning (due in
 * minutes). After that it waits for the next session, so a hard word cannot loop forever.
 */
export const MAX_EXTRA_SHOWINGS = 2;

/** FSRS states 1 Learning and 3 Relearning: due again within minutes. */
function isLearning(card: VocabCard): boolean {
  return card.fsrs.state === 1 || card.fsrs.state === 3;
}

/**
 * Today's review session. It is built once, when the settings and the stored cards are read.
 * New cards are created on the fly: they are stored (introduced) with their first rating.
 */
export function useVocabSession({ now = Date.now }: { now?: () => number } = {}): VocabSession {
  const { vocab } = useRepositories();
  const { settings, loaded } = useSettings();
  const vocabulary = useVocabulary();
  const [items, setItems] = useState<SessionItem[] | undefined>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  /** Words that already have a produce card (stored or created in this session). */
  const produceWords = useRef(new Set<string>());
  const shownAt = useRef(0);
  /** Extra showings per card id. */
  const extraShowings = useRef(new Map<string, number>());
  /** Guards against a second rating (double tap) while one is being saved. */
  const inFlight = useRef(false);
  /** Set once the session is built: later settings changes do not rebuild it. */
  const built = useRef(false);
  const [clock] = useState(() => now);

  const level = settings.targetLevel;
  const vocabSettings = settings.vocab;

  useEffect(() => {
    if (!loaded || built.current) return;
    let active = true;
    // The decks load on demand (a chunk per deck); the session waits for them.
    Promise.all([vocab.listCards(), vocab.listOwnWords(), vocabulary.loadDecks(level)]).then(
      ([cards, ownWords, decks]) => {
        if (!active) return;
        built.current = true;
        const at = clock();
        const input = sessionInputFor({ cards, ownWords }, decks, vocabSettings, level, at);
        const words = wordIndex(decks, ownWordsOf(ownWords, level));
        const session = buildSession(input);
        const fresh = session.fresh.map(
          (item): VocabCard =>
            item.existing ?? {
              id: crypto.randomUUID(),
              wordId: item.wordId,
              kind: item.kind,
              source: isOwnWordId(item.wordId) ? 'own' : 'deck',
              addedByUser: false,
              fsrs: newFsrsState(at),
              createdAt: at,
            },
        );
        const sessionItems: SessionItem[] = [];
        for (const card of [...session.due, ...fresh]) {
          const word = words.get(card.wordId);
          if (word) sessionItems.push({ card, word });
        }
        produceWords.current = new Set(
          cards.filter((c) => c.kind === 'produce').map((c) => c.wordId),
        );
        shownAt.current = at;
        setItems(sessionItems);
      },
      (error: unknown) => {
        console.error('Could not read the vocabulary', error);
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [loaded, vocab, vocabulary, level, vocabSettings, clock, attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  const rate = useCallback(
    async (rating: Rating) => {
      const item = items?.[index];
      if (!item || inFlight.current) return;
      inFlight.current = true;
      const at = clock();
      // `introducedAt` is the moment of this first rating: a card shown before midnight and rated
      // after it counts against the new day's limit (the day it was really introduced).
      const { card, log } = reviewCard(item.card, rating, at);
      setSaving(true);
      setSaveError(false);
      try {
        await vocab.review(card, {
          ...log,
          id: crypto.randomUUID(),
          elapsedMs: Math.max(0, at - shownAt.current),
        });
      } catch (error) {
        console.error('Could not save the review', error);
        setSaveError(true);
        setSaving(false);
        inFlight.current = false;
        return;
      }
      if (
        card.kind === 'recognise' &&
        item.word.example !== undefined &&
        shouldUnlockProduce(card) &&
        !produceWords.current.has(card.wordId)
      ) {
        produceWords.current.add(card.wordId);
        try {
          await vocab.saveCard({
            id: crypto.randomUUID(),
            wordId: card.wordId,
            kind: 'produce',
            source: card.source,
            addedByUser: false,
            fsrs: newFsrsState(at),
            createdAt: at,
          });
        } catch (error) {
          // Not lost: the session offers the produce card of a stable word even when it is missing.
          console.error('Could not create the produce card', error);
        }
      }
      const extra = extraShowings.current.get(card.id) ?? 0;
      const showAgain = isLearning(card) && extra < MAX_EXTRA_SHOWINGS;
      if (showAgain) extraShowings.current.set(card.id, extra + 1);
      shownAt.current = clock();
      setItems((previous) =>
        previous && showAgain ? [...previous, { card, word: item.word }] : previous,
      );
      setRatings((previous) => [...previous, rating]);
      setIndex((previous) => previous + 1);
      setSaving(false);
      inFlight.current = false;
    },
    [items, index, vocab, clock],
  );

  const list = items ?? [];
  const reviewedCards = new Set(list.slice(0, index).map((item) => item.card.id)).size;
  return {
    status: failed ? 'error' : items ? 'ready' : 'loading',
    items: list,
    index,
    current: list[index],
    done: items !== undefined && index >= list.length,
    ratings,
    reviewedCards,
    saving,
    saveError,
    rate,
    retry,
  };
}
