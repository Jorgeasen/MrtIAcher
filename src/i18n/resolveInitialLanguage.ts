import { UI_LANGUAGES, type UiLanguage } from '../data/settings';

export function resolveInitialLanguage(
  stored: UiLanguage | null,
  navigatorLanguages: readonly string[],
): UiLanguage {
  if (stored) return stored;
  for (const tag of navigatorLanguages) {
    const prefix = tag.toLowerCase().split('-')[0];
    const match = UI_LANGUAGES.find((l) => l === prefix);
    if (match) return match;
  }
  return 'en';
}
