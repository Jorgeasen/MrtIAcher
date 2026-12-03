import rawIndex from 'virtual:content-index';
import { contentIndexSchema, type ContentIndex } from './contentIndexSchema';

export type { ContentIndex };

/**
 * The content index (`virtual:content-index`, built from `content/` at build time): enough to list
 * and compose tasks and decks without loading their bodies, which load on demand.
 */
export const contentIndex: ContentIndex = contentIndexSchema.parse(rawIndex);
