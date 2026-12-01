import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { UiLanguage } from '../data/settings';
import en from './locales/en.json';
import es from './locales/es.json';

export async function initI18n(lng: UiLanguage): Promise<typeof i18n> {
  if (i18n.isInitialized) {
    await i18n.changeLanguage(lng);
    return i18n;
  }
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, es: { translation: es } },
    lng,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });
  return i18n;
}
