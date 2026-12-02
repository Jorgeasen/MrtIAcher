import { isLevel, type Level } from '../domain/types';
import type { CardKind, FsrsState, Rating, ReviewLog, VocabCard } from '../domain/vocab/types';

/** Own-word ids carry this prefix so they can never match a deck word id (`<level>-word-…`). */
export const OWN_WORD_ID_PREFIX = 'own-';

export function isOwnWordId(id: string): boolean {
  return id.startsWith(OWN_WORD_ID_PREFIX);
}

export function newOwnWordId(): string {
  return `${OWN_WORD_ID_PREFIX}${crypto.randomUUID()}`;
}

/** A word the learner added from a reading or listening exercise. */
export interface OwnWord {
  /** Starts with OWN_WORD_ID_PREFIX (see newOwnWordId). */
  id: string;
  level: Level;
  word: string;
  translation: string;
  definition?: string;
  /** Example sentence; without it the word has no produce card. */
  example?: string;
  /** Form to type in the produce card when it differs from `word`. */
  answer?: string;
  createdFrom: { activity: 'reading' | 'listening'; taskId: string };
  createdAt: number; // epoch ms
}

export interface VocabRepository {
  /** All cards, ordered by id. */
  listCards(): Promise<VocabCard[]>;
  /** Upsert. Rejects an invalid card. */
  saveCard(card: VocabCard): Promise<void>;
  /**
   * Saves the reviewed card and appends its log atomically: if either write fails, neither is
   * stored. Logs are append-only, so reusing a log id rejects.
   */
  review(card: VocabCard, log: ReviewLog): Promise<void>;
  /** Cards introduced by the daily session (not `addedByUser`) at or after `since`. */
  countIntroducedSince(since: number): Promise<number>;
  /** Oldest first (by createdAt, ties by id). */
  listOwnWords(): Promise<OwnWord[]>;
  /** Upsert. Rejects an invalid word. */
  saveOwnWord(word: OwnWord): Promise<void>;
  /**
   * Deletes the own word, its own cards (`source: 'own'` with that wordId) and their review logs
   * atomically. Ids that are not own-word ids are ignored.
   */
  deleteOwnWord(id: string): Promise<void>;
  /** Logs with reviewedAt >= since (all when omitted), oldest first (ties by id). */
  listLogs(since?: number): Promise<ReviewLog[]>;
}

const CARD_KINDS: readonly CardKind[] = ['recognise', 'produce'];
const FSRS_NUMBERS = [
  'due',
  'stability',
  'difficulty',
  'elapsedDays',
  'scheduledDays',
  'learningSteps',
  'reps',
  'lapses',
] as const;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCardKind(value: unknown): value is CardKind {
  return CARD_KINDS.some((kind) => kind === value);
}

function isRating(value: unknown): value is Rating {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

function isFsrsStateCode(value: unknown): value is FsrsState['state'] {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function isOptional<T>(value: unknown, guard: (v: unknown) => v is T): boolean {
  return value === undefined || guard(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function sanitizeFsrs(raw: unknown): FsrsState | undefined {
  if (!isRecord(raw)) return undefined;
  if (!FSRS_NUMBERS.every((key) => isFiniteNumber(raw[key]))) return undefined;
  if (!isFsrsStateCode(raw.state) || !isOptional(raw.lastReview, isFiniteNumber)) return undefined;
  const r = raw as unknown as FsrsState;
  return {
    due: r.due,
    stability: r.stability,
    difficulty: r.difficulty,
    elapsedDays: r.elapsedDays,
    scheduledDays: r.scheduledDays,
    learningSteps: r.learningSteps,
    reps: r.reps,
    lapses: r.lapses,
    state: r.state,
    ...(r.lastReview !== undefined ? { lastReview: r.lastReview } : {}),
  };
}

/** Returns a clean copy, or undefined for a corrupt row (ignored by the repositories). */
export function sanitizeVocabCard(raw: unknown): VocabCard | undefined {
  if (!isRecord(raw)) return undefined;
  const fsrs = sanitizeFsrs(raw.fsrs);
  if (
    !fsrs ||
    !isString(raw.id) ||
    !isString(raw.wordId) ||
    !isCardKind(raw.kind) ||
    (raw.source !== 'deck' && raw.source !== 'own') ||
    typeof raw.addedByUser !== 'boolean' ||
    !isFiniteNumber(raw.createdAt) ||
    !isOptional(raw.introducedAt, isFiniteNumber)
  ) {
    return undefined;
  }
  return {
    id: raw.id,
    wordId: raw.wordId,
    kind: raw.kind,
    source: raw.source,
    addedByUser: raw.addedByUser,
    fsrs,
    createdAt: raw.createdAt,
    ...(raw.introducedAt !== undefined ? { introducedAt: raw.introducedAt as number } : {}),
  };
}

export function sanitizeReviewLog(raw: unknown): ReviewLog | undefined {
  if (!isRecord(raw)) return undefined;
  if (
    !isString(raw.id) ||
    !isString(raw.cardId) ||
    !isString(raw.wordId) ||
    !isCardKind(raw.kind) ||
    !isRating(raw.rating) ||
    !isFiniteNumber(raw.reviewedAt) ||
    !isOptional(raw.elapsedMs, isFiniteNumber)
  ) {
    return undefined;
  }
  return {
    id: raw.id,
    cardId: raw.cardId,
    wordId: raw.wordId,
    kind: raw.kind,
    rating: raw.rating,
    reviewedAt: raw.reviewedAt,
    ...(raw.elapsedMs !== undefined ? { elapsedMs: raw.elapsedMs as number } : {}),
  };
}

export function sanitizeOwnWord(raw: unknown): OwnWord | undefined {
  if (!isRecord(raw) || !isRecord(raw.createdFrom)) return undefined;
  const from = raw.createdFrom;
  if (
    !isString(raw.id) ||
    !isOwnWordId(raw.id) ||
    !isLevel(raw.level) ||
    !isString(raw.word) ||
    !isString(raw.translation) ||
    !isOptional(raw.definition, isString) ||
    !isOptional(raw.example, isString) ||
    !isOptional(raw.answer, isString) ||
    (from.activity !== 'reading' && from.activity !== 'listening') ||
    !isString(from.taskId) ||
    !isFiniteNumber(raw.createdAt)
  ) {
    return undefined;
  }
  const { definition, example, answer } = raw;
  return {
    id: raw.id,
    level: raw.level,
    word: raw.word,
    translation: raw.translation,
    ...(isString(definition) ? { definition } : {}),
    ...(isString(example) ? { example } : {}),
    ...(isString(answer) ? { answer } : {}),
    createdFrom: { activity: from.activity, taskId: from.taskId },
    createdAt: raw.createdAt,
  };
}

/** Sanitizes a value about to be written; throws if it is invalid. */
export function requireValid<T>(
  value: T,
  sanitize: (raw: unknown) => T | undefined,
  what: string,
): T {
  const clean = sanitize(value);
  if (!clean) throw new TypeError(`Invalid ${what}`);
  return clean;
}

export function compareById(a: { id: string }, b: { id: string }): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function compareOwnWords(a: OwnWord, b: OwnWord): number {
  return a.createdAt - b.createdAt || compareById(a, b);
}

export function compareLogs(a: ReviewLog, b: ReviewLog): number {
  return a.reviewedAt - b.reviewedAt || compareById(a, b);
}

export function isIntroducedBySessionSince(card: VocabCard, since: number): boolean {
  return !card.addedByUser && card.introducedAt !== undefined && card.introducedAt >= since;
}

export function isOwnCardOf(card: Pick<VocabCard, 'wordId' | 'source'>, wordId: string): boolean {
  return card.source === 'own' && card.wordId === wordId;
}
