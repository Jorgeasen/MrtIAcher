import { z } from 'zod';
import { LEVELS } from '../domain/types';
import type { Level } from '../domain/types';

/**
 * Mazo de vocabulario: `content/<level>/vocabulary/<id>.json`. Esquema sin Vite, para que
 * validate:content (tsx) pueda importarlo; el cargador está en `vocabulary.ts`.
 */
export const PARTS_OF_SPEECH = ['noun', 'verb', 'adjective', 'adverb', 'phrase', 'other'] as const;
export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number];

export interface DeckWord {
  /** `<level>-word-<palabra>-<categoría>[-N]` (p. ej. `b1-word-reliable-adj`; `-2` para un segundo sentido). Clave en IndexedDB: no se renombra. */
  id: string;
  word: string;
  partOfSpeech: PartOfSpeech;
  definition: string;
  translation: string;
  /** Frase con un único `___` en el lugar de `answer`. */
  example: string;
  answer: string;
  accepted?: string[];
}

export interface VocabularyDeck {
  id: string;
  level: Level;
  topic: string;
  title: string;
  source: { origin: 'original'; author: string; reviewedBy?: string };
  words: DeckWord[];
  /** Palabras del mazo que la lista CEFR-J no tiene o sitúa por encima del nivel. */
  allowedWords?: string[];
}

const nonBlank = z.string().refine((s) => s.trim().length > 0, 'must not be blank');

const DECK_ID = /^(b1|b2)-vocabulary-deck-\d{4}$/;
// An optional numeric suffix marks a second sense of a word (`b1-word-bill-noun-2`): ids are never renamed.
const WORD_ID = /^(b1|b2)-word-[a-z]+(?:-[a-z]+)*-[a-z]+(?:-\d+)?$/;
const GAP = '___';

const deckWordSchema = z
  .strictObject({
    id: z
      .string()
      .regex(WORD_ID, "must look like '<level>-word-<word>-<category>[-N]' (lower case)"),
    word: nonBlank,
    partOfSpeech: z.enum(PARTS_OF_SPEECH),
    definition: nonBlank,
    translation: nonBlank,
    example: nonBlank,
    answer: nonBlank,
    accepted: z.array(nonBlank).optional(),
  })
  .superRefine((word, ctx) => {
    const gaps = word.example.split(GAP).length - 1;
    if (gaps !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['example'],
        message: `must contain exactly one '${GAP}' (found ${gaps})`,
      });
    }
  });

export const vocabularyDeckSchema: z.ZodType<VocabularyDeck> = z
  .strictObject({
    id: z.string().regex(DECK_ID, "must look like '<level>-vocabulary-deck-NNNN'"),
    level: z.enum(LEVELS),
    topic: nonBlank,
    title: nonBlank,
    source: z.strictObject({
      origin: z.literal('original'),
      author: nonBlank,
      reviewedBy: nonBlank.optional(),
    }),
    words: z.array(deckWordSchema).min(1),
    allowedWords: z.array(nonBlank).optional(),
  })
  .superRefine((deck, ctx) => {
    const prefix = deck.level.toLowerCase();
    if (!deck.id.startsWith(`${prefix}-`)) {
      ctx.addIssue({ code: 'custom', path: ['id'], message: `must start with '${prefix}-'` });
    }
    const seen = new Set<string>();
    deck.words.forEach((word, index) => {
      const path = ['words', index, 'id'];
      if (!word.id.startsWith(`${prefix}-word-`)) {
        ctx.addIssue({ code: 'custom', path, message: `must start with '${prefix}-word-'` });
      }
      if (seen.has(word.id)) {
        ctx.addIssue({ code: 'custom', path, message: `duplicate word id '${word.id}'` });
      }
      seen.add(word.id);
    });
  });
