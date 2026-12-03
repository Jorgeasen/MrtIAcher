/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRepositories } from '../../data/RepositoryProvider';
import {
  DEFAULT_SETTINGS,
  mergeSettings,
  type Settings,
  type SettingsPatch,
} from '../../data/settings';

interface SettingsContextValue {
  settings: Settings;
  /** False until the stored settings have been read (until then `settings` are the defaults). */
  loaded: boolean;
  /**
   * The stored settings could not be read: `settings` are the defaults, not what is stored.
   * Screens must not offer first-run choices (e.g. the vocabulary topics) that would overwrite them.
   */
  error: boolean;
  /** Optimistic: shows the patch, persists, and rolls back (returning false) on failure. */
  update: (patch: SettingsPatch) => Promise<boolean>;
  /** Re-reads the stored settings (after something else wrote them, e.g. an import). */
  reload: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { settings: repo } = useRepositories();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const latest = useRef(settings);

  useEffect(() => {
    latest.current = settings;
  }, [settings]);

  useEffect(() => {
    let active = true;
    repo.get().then(
      (s) => {
        if (!active) return;
        setSettings(s);
        setLoaded(true);
      },
      (error: unknown) => {
        console.error('Could not read settings', error);
        if (!active) return;
        setError(true);
        setLoaded(true);
      },
    );
    return () => {
      active = false;
    };
  }, [repo]);

  async function update(patch: SettingsPatch): Promise<boolean> {
    const previous = latest.current;
    setSettings(mergeSettings(previous, patch));
    try {
      setSettings(await repo.update(patch));
      return true;
    } catch (error) {
      console.error('Could not save settings', error);
      setSettings(previous);
      return false;
    }
  }

  async function reload(): Promise<void> {
    try {
      setSettings(await repo.get());
      setError(false);
    } catch (error) {
      console.error('Could not read settings', error);
    }
  }

  return (
    <SettingsContext.Provider value={{ settings, loaded, error, update, reload }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings must be used within a SettingsProvider');
  return value;
}
