import { z } from 'zod';
import {
  ACTIVITIES,
  LEVELS,
  OBJECTIVE_TASK_TYPES,
  ORAL_TASK_TYPES,
  WRITING_TASK_TYPES,
} from '../domain/types';

/**
 * Shape of the content index (`virtual:content-index`). No Vite here: the index plugin
 * (`scripts/lib/contentIndex.ts`, run by Vite's config loader) validates every entry with it, and
 * the app parses the module with it again.
 */
export const taskIndexEntrySchema = z.object({
  id: z.string().min(1),
  level: z.enum(LEVELS),
  activity: z.enum(ACTIVITIES),
  slot: z.string().min(1),
  type: z.enum([...OBJECTIVE_TASK_TYPES, ...WRITING_TASK_TYPES, ...ORAL_TASK_TYPES]),
  topic: z.string(),
  title: z.string(),
});

export const deckIndexEntrySchema = z.object({
  id: z.string().min(1),
  level: z.enum(LEVELS),
  topic: z.string(),
  title: z.string(),
  wordCount: z.number().int().nonnegative(),
});

export const contentIndexSchema = z.object({
  tasks: z.array(taskIndexEntrySchema),
  decks: z.array(deckIndexEntrySchema),
});

export type ContentIndex = z.infer<typeof contentIndexSchema>;
