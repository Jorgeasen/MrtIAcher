import { isLevel, type Level } from '../domain/types';

export const UI_LANGUAGES = ['en', 'es'] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];

/** `uiLanguage: null` means "follow the browser". */
export interface Settings {
  uiLanguage: UiLanguage | null;
  targetLevel: Level;
  /** Speaking: transcribe recordings in the browser (off by default). */
  transcription: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  uiLanguage: null,
  targetLevel: 'B1',
  transcription: false,
};

function isUiLanguage(value: unknown): value is UiLanguage {
  return UI_LANGUAGES.some((lang) => lang === value);
}

/** Invalid or missing fields fall back to DEFAULT_SETTINGS. */
export function sanitizeSettings(raw: unknown): Settings {
  const source: Record<string, unknown> =
    typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    uiLanguage: isUiLanguage(source.uiLanguage) ? source.uiLanguage : DEFAULT_SETTINGS.uiLanguage,
    targetLevel: isLevel(source.targetLevel) ? source.targetLevel : DEFAULT_SETTINGS.targetLevel,
    transcription:
      typeof source.transcription === 'boolean'
        ? source.transcription
        : DEFAULT_SETTINGS.transcription,
  };
}

export interface SettingsRepository {
  get(): Promise<Settings>;
  /** Returns the resulting (sanitized) settings. */
  update(patch: Partial<Settings>): Promise<Settings>;
}
