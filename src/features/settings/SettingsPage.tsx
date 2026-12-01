import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRepositories } from '../../data/RepositoryProvider';
import {
  DEFAULT_SETTINGS,
  UI_LANGUAGES,
  type Settings,
  type UiLanguage,
} from '../../data/settings';
import { LEVELS } from '../../domain/types';
import { initI18n } from '../../i18n';
import { resolveInitialLanguage } from '../../i18n/resolveInitialLanguage';

const AUTO = 'auto';

export function SettingsPage() {
  const { t } = useTranslation();
  const { settings: repo } = useRepositories();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    let active = true;
    void repo.get().then((s) => {
      if (active) setSettings(s);
    });
    return () => {
      active = false;
    };
  }, [repo]);

  async function persist(patch: Partial<Settings>): Promise<boolean> {
    const previous = settings;
    setSettings({ ...previous, ...patch });
    try {
      setSettings(await repo.update(patch));
      return true;
    } catch (error) {
      console.error('Could not save settings', error);
      setSettings(previous);
      return false;
    }
  }

  async function changeLanguage(value: string) {
    const uiLanguage = UI_LANGUAGES.find((l) => l === value) ?? null;
    if (await persist({ uiLanguage })) {
      await initI18n(resolveInitialLanguage(uiLanguage, navigator.languages));
    }
  }

  async function changeLevel(value: string) {
    const targetLevel = LEVELS.find((l) => l === value);
    if (targetLevel) await persist({ targetLevel });
  }

  const labels: Record<UiLanguage, string> = {
    en: t('settings.languageEn'),
    es: t('settings.languageEs'),
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.settings')}</h1>
      <div className="flex flex-col gap-1">
        <label htmlFor="ui-language" className="text-sm font-medium">
          {t('settings.language')}
        </label>
        <select
          id="ui-language"
          className="rounded border border-slate-300 bg-white px-2 py-2"
          value={settings.uiLanguage ?? AUTO}
          onChange={(e) => void changeLanguage(e.target.value)}
        >
          <option value={AUTO}>{t('settings.languageAuto')}</option>
          {UI_LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {labels[l]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="target-level" className="text-sm font-medium">
          {t('settings.targetLevel')}
        </label>
        <select
          id="target-level"
          className="rounded border border-slate-300 bg-white px-2 py-2"
          value={settings.targetLevel}
          onChange={(e) => void changeLevel(e.target.value)}
        >
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
