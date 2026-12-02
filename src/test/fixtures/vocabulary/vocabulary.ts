import { createVocabulary, type Vocabulary } from '../../../content/vocabulary';
import type { VocabularyDeck } from '../../../content/vocabularyDeck';

/**
 * A Vocabulary built from in-memory decks (paths derived from level and id). Kept apart from
 * `decks.ts`, which the Node scripts import: this module pulls in the Vite-only loader.
 */
export function vocabularyOf(...decks: VocabularyDeck[]): Vocabulary {
  return createVocabulary(
    Object.fromEntries(
      decks.map((deck) => [
        `/content/${deck.level.toLowerCase()}/vocabulary/${deck.id}.json`,
        deck,
      ]),
    ),
  );
}
