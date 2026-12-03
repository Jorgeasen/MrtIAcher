import { z } from 'zod';
import {
  ACTIVITIES,
  LEVELS,
  OBJECTIVE_TASK_TYPES,
  ORAL_TASK_TYPES,
  WRITING_TASK_TYPES,
} from '../domain/types';
import rawIndex from 'virtual:content-index';

/**
 * The content index (`virtual:content-index`, built from `content/` at build time): enough to list
 * and compose tasks and decks without loading their bodies, which load on demand.
 */
export const contentIndexSchema = z.object({
  tasks: z.array(
    z.object({
      id: z.string(),
      level: z.enum(LEVELS),
      activity: z.enum(ACTIVITIES),
      slot: z.string(),
      type: z.enum([...OBJECTIVE_TASK_TYPES, ...WRITING_TASK_TYPES, ...ORAL_TASK_TYPES]),
      topic: z.string(),
      title: z.string(),
    }),
  ),
  decks: z.array(
    z.object({
      id: z.string(),
      level: z.enum(LEVELS),
      topic: z.string(),
      title: z.string(),
      wordCount: z.number().int().nonnegative(),
    }),
  ),
});

export type ContentIndex = z.infer<typeof contentIndexSchema>;

export const contentIndex: ContentIndex = contentIndexSchema.parse(rawIndex);
