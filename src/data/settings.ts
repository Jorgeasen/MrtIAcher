import { isLevel, LEVELS, type Level } from '../domain/types';

export const UI_LANGUAGES = ['en', 'es'] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];

/**
 * How a solo speaking practice uses the microphone when transcription is on: record only, transcribe
 * only (nothing is recorded) or both (when the browser can share the microphone).
 */
export const SPEAKING_CAPTURES = ['record', 'transcribe', 'both'] as const;
export type SpeakingCapture = (typeof SPEAKING_CAPTURES)[number];

/** Vocabulary practice: daily limit of new cards and the deck topics in use per level. */
export interface VocabSettings {
  /** Integer from VOCAB_NEW_PER_DAY_MIN to VOCAB_NEW_PER_DAY_MAX. */
  newPerDay: number;
  /** Deck topic ids per level; a missing level means no topic chosen yet. */
  activeTopics: Partial<Record<Level, string[]>>;
}

export const VOCAB_NEW_PER_DAY_MIN = 1;
export const VOCAB_NEW_PER_DAY_MAX = 50;
export const DEFAULT_VOCAB_NEW_PER_DAY = 10;

/** `uiLanguage: null` means "follow the browser". */
export interface Settings {
  uiLanguage: UiLanguage | null;
  targetLevel: Level;
  /** Speaking: transcribe recordings in the browser (off by default). */
  transcription: boolean;
  /** Last capture choice on this device; missing means the platform default. */
  speakingCapture?: SpeakingCapture;
  vocab: VocabSettings;
  /** Optional name for the greeting: trimmed, 1 to DISPLAY_NAME_MAX_LENGTH characters. */
  displayName?: string;
  /** Optional exam day as a valid calendar date `YYYY-MM-DD`. */
  examDate?: string;
}

export const DISPLAY_NAME_MAX_LENGTH = 40;
export const EXAM_YEAR_MIN = 2000;
export const EXAM_YEAR_MAX = 2100;

/** Deep-frozen: copy it (sanitizeSettings) before keeping it as mutable state. */
export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  uiLanguage: null,
  targetLevel: 'B1',
  transcription: false,
  vocab: Object.freeze({
    newPerDay: DEFAULT_VOCAB_NEW_PER_DAY,
    activeTopics: Object.freeze({}),
  }),
});

function isUiLanguage(value: unknown): value is UiLanguage {
  return UI_LANGUAGES.some((lang) => lang === value);
}

function isSpeakingCapture(value: unknown): value is SpeakingCapture {
  return SPEAKING_CAPTURES.some((choice) => choice === value);
}

function sanitizeDisplayName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.trim();
  return name.length >= 1 && name.length <= DISPLAY_NAME_MAX_LENGTH ? name : undefined;
}

/** Accepts only a real calendar date written as YYYY-MM-DD (so not 2027-02-30)
 * in the years EXAM_YEAR_MIN to EXAM_YEAR_MAX (browsers emit 0002-02-10 while a year is typed). */
function sanitizeExamDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < EXAM_YEAR_MIN || year > EXAM_YEAR_MAX) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? value : undefined;
}

function isNewPerDay(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= VOCAB_NEW_PER_DAY_MIN &&
    value <= VOCAB_NEW_PER_DAY_MAX
  );
}

/** Always returns fresh objects. Unknown levels and non-string topics are dropped. */
function sanitizeVocabSettings(raw: unknown): VocabSettings {
  const source: Record<string, unknown> =
    typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const topics: unknown = source.activeTopics;
  const activeTopics: Partial<Record<Level, string[]>> = {};
  if (typeof topics === 'object' && topics !== null && !Array.isArray(topics)) {
    for (const level of LEVELS) {
      const list: unknown = (topics as Record<string, unknown>)[level];
      if (Array.isArray(list)) {
        activeTopics[level] = list.filter((topic): topic is string => typeof topic === 'string');
      }
    }
  }
  return {
    newPerDay: isNewPerDay(source.newPerDay) ? source.newPerDay : DEFAULT_VOCAB_NEW_PER_DAY,
    activeTopics,
  };
}

/** Invalid or missing fields fall back to DEFAULT_SETTINGS. */
export function sanitizeSettings(raw: unknown): Settings {
  const source: Record<string, unknown> =
    typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const displayName = sanitizeDisplayName(source.displayName);
  const examDate = sanitizeExamDate(source.examDate);
  return {
    uiLanguage: isUiLanguage(source.uiLanguage) ? source.uiLanguage : DEFAULT_SETTINGS.uiLanguage,
    targetLevel: isLevel(source.targetLevel) ? source.targetLevel : DEFAULT_SETTINGS.targetLevel,
    transcription:
      typeof source.transcription === 'boolean'
        ? source.transcription
        : DEFAULT_SETTINGS.transcription,
    ...(isSpeakingCapture(source.speakingCapture)
      ? { speakingCapture: source.speakingCapture }
      : {}),
    vocab: sanitizeVocabSettings(source.vocab),
    ...(displayName !== undefined ? { displayName } : {}),
    ...(examDate !== undefined ? { examDate } : {}),
  };
}

/** `vocab` is merged field by field: patching `newPerDay` keeps `activeTopics`. */
export type SettingsPatch = Partial<Omit<Settings, 'vocab'>> & { vocab?: Partial<VocabSettings> };

/** Applies a patch to the current settings and sanitizes the result. */
export function mergeSettings(current: Settings, patch: SettingsPatch): Settings {
  return sanitizeSettings({ ...current, ...patch, vocab: { ...current.vocab, ...patch.vocab } });
}

export interface SettingsRepository {
  get(): Promise<Settings>;
  /** Returns the resulting (sanitized) settings. */
  update(patch: SettingsPatch): Promise<Settings>;
}
