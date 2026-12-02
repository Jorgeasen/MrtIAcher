import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useVocabulary } from '../../content/VocabularyProvider';
import { useRepositories } from '../../data/RepositoryProvider';
import { isOwnWordId } from '../../data/vocab';
import { newFsrsState, reviewCard, shouldUnlockProduce } from '../../domain/vocab/fsrs';
import { buildSession } from '../../domain/vocab/session';
import type { Rating, VocabCard } from '../../domain/vocab/types';
import { ownWordsOf, sessionInputFor, wordIndex, type VocabWord } from './vocabData';

export interface SessionItem {
  card: VocabCard;
  word: VocabWord;
}

export interface VocabSession {
  status: 'loading' | 'ready';
  /** Fixed when the session starts: due cards first, then new ones. */
  items: SessionItem[];
  /** Position of the current card; equals `items.length` when the session is over. */
  index: number;
  current: SessionItem | undefined;
  done: boolean;
  /** Ratings given so far, in order. */
  ratings: Rating[];
  saving: boolean;
  /** The last rating could not be saved: the card stays so the learner can rate it again. */
  saveError: boolean;
  rate: (rating: Rating) => Promise<void>;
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
  const [index, setIndex] = useState(0);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  /** Words that already have a produce card (stored or created in this session). */
  const produceWords = useRef(new Set<string>());
  const shownAt = useRef(0);
  /** Set once the session is built: later settings changes do not rebuild it. */
  const built = useRef(false);
  const [clock] = useState(() => now);

  const level = settings.targetLevel;
  const vocabSettings = settings.vocab;

  useEffect(() => {
    if (!loaded || built.current) return;
    let active = true;
    Promise.all([vocab.listCards(), vocab.listOwnWords()]).then(
      ([cards, ownWords]) => {
        if (!active) return;
        built.current = true;
        const at = clock();
        const decks = vocabulary.getDecks(level);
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
        if (active) setItems([]);
      },
    );
    return () => {
      active = false;
    };
  }, [loaded, vocab, vocabulary, level, vocabSettings, clock]);

  const rate = useCallback(
    async (rating: Rating) => {
      const item = items?.[index];
      if (!item || saving) return;
      const at = clock();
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
      shownAt.current = clock();
      setRatings((previous) => [...previous, rating]);
      setIndex((previous) => previous + 1);
      setSaving(false);
    },
    [items, index, saving, vocab, clock],
  );

  const list = items ?? [];
  return {
    status: items ? 'ready' : 'loading',
    items: list,
    index,
    current: list[index],
    done: items !== undefined && index >= list.length,
    ratings,
    saving,
    saveError,
    rate,
  };
}
