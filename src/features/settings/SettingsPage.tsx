import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../app/settings/SettingsProvider';
import {
  DISPLAY_NAME_MAX_LENGTH,
  EXAM_YEAR_MAX,
  EXAM_YEAR_MIN,
  UI_LANGUAGES,
  sanitizeSettings,
  VOCAB_NEW_PER_DAY_MAX,
  VOCAB_NEW_PER_DAY_MIN,
  type UiLanguage,
} from '../../data/settings';
import { LEVELS } from '../../domain/types';
import { initI18n } from '../../i18n';
import { resolveInitialLanguage } from '../../i18n/resolveInitialLanguage';
import { useSpeech } from '../../speech/SpeechProvider';
import { Card } from '../../ui/Card';
import { FIELD_BASE_CLASS } from '../../ui/fieldClass';
import { LINK_CLASS } from '../../ui/linkClass';
import { PageHeader } from '../../ui/PageHeader';
import { BackupSection } from './BackupSection';

const AUTO = 'auto';

const FIELD = `${FIELD_BASE_CLASS} min-h-11 px-3 py-2`;

const NEW_PER_DAY_OPTIONS = Array.from(
  { length: VOCAB_NEW_PER_DAY_MAX - VOCAB_NEW_PER_DAY_MIN + 1 },
  (_, i) => VOCAB_NEW_PER_DAY_MIN + i,
);

const CREDIT_LINKS = [
  { key: 'settings.creditsPiper', href: 'https://github.com/rhasspy/piper' },
  { key: 'settings.creditsVctk', href: 'https://datashare.ed.ac.uk/handle/10283/3443' },
  { key: 'settings.creditsLibritts', href: 'https://www.openslr.org/141/' },
  { key: 'settings.creditsCefrj', href: 'https://github.com/openlanguageprofiles/olp-en-cefrj' },
] as const;

const NAME_SAVE_DELAY_MS = 300;

/**
 * The raw text stays local (so typed spaces survive) and is saved shortly after typing stops and
 * when the field goes away (iOS does not reliably blur, and React fires no onBlur on unmount).
 */
function DisplayNameInput() {
  const { settings, update } = useSettings();
  const saved = settings.displayName;
  const [name, setName] = useState(saved ?? '');
  // The last value we saved, to tell our own write from a change made elsewhere (a backup import).
  const [sent, setSent] = useState(saved);
  const [seen, setSeen] = useState(saved);
  if (saved !== seen) {
    setSeen(saved);
    if (saved !== sent) {
      setSent(saved);
      setName(saved ?? '');
    }
  }
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const persist = useRef(update);
  useEffect(() => {
    persist.current = update;
  });

  function flush() {
    clearTimeout(timer.current);
    if (pending.current === null) return;
    const value = pending.current;
    pending.current = null;
    setSent(sanitizeSettings({ displayName: value }).displayName);
    void persist.current({ displayName: value });
  }
  useEffect(() => flush, []);

  return (
    <input
      id="display-name"
      type="text"
      maxLength={DISPLAY_NAME_MAX_LENGTH}
      aria-describedby="personal-hint"
      className={FIELD}
      value={name}
      onChange={(e) => {
        setName(e.target.value);
        pending.current = e.target.value;
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, NAME_SAVE_DELAY_MS);
      }}
      onBlur={flush}
    />
  );
}

/**
 * The raw value stays local: while the year is typed Chrome reports partial dates (0002-02-10),
 * which the settings would drop, erasing the saved date and resetting the field mid-typing. Only a
 * cleared field or a valid date is saved; a change made elsewhere (a backup import) shows up.
 */
function ExamDateInput() {
  const { settings, update } = useSettings();
  const saved = settings.examDate;
  const [value, setValue] = useState(saved ?? '');
  const [sent, setSent] = useState(saved);
  const [seen, setSeen] = useState(saved);
  if (saved !== seen) {
    setSeen(saved);
    if (saved !== sent) {
      setSent(saved);
      setValue(saved ?? '');
    }
  }

  return (
    <input
      id="exam-date"
      type="date"
      min={`${EXAM_YEAR_MIN}-01-01`}
      max={`${EXAM_YEAR_MAX}-12-31`}
      aria-describedby="personal-hint"
      className={FIELD}
      value={value}
      onChange={(e) => {
        const next = e.target.value;
        setValue(next);
        const valid = sanitizeSettings({ examDate: next }).examDate;
        if (next !== '' && valid === undefined) return;
        setSent(valid);
        void update({ examDate: next });
      }}
    />
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const { settings, update: persist } = useSettings();
  const { transcriptionSupported } = useSpeech();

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
    <div>
      <PageHeader variant="compact" title={t('nav.settings')} />
      <div className="space-y-4">
        <Card className="space-y-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="display-name" className="text-sm font-semibold">
              {t('settings.displayName')}
            </label>
            <DisplayNameInput />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="exam-date" className="text-sm font-semibold">
              {t('settings.examDate')}
            </label>
            <ExamDateInput />
            <p id="personal-hint" className="text-sm text-ink/75">
              {t('settings.personalHint')}
            </p>
          </div>
        </Card>
        <Card className="space-y-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="ui-language" className="text-sm font-semibold">
              {t('settings.language')}
            </label>
            <select
              id="ui-language"
              className={FIELD}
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
            <label htmlFor="target-level" className="text-sm font-semibold">
              {t('settings.targetLevel')}
            </label>
            <select
              id="target-level"
              className={FIELD}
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
          <div className="flex flex-col gap-1">
            <label htmlFor="new-per-day" className="text-sm font-semibold">
              {t('settings.newPerDay')}
            </label>
            <select
              id="new-per-day"
              aria-describedby="new-per-day-hint"
              className={FIELD}
              value={settings.vocab.newPerDay}
              onChange={(e) => void persist({ vocab: { newPerDay: Number(e.target.value) } })}
            >
              {NEW_PER_DAY_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <p id="new-per-day-hint" className="text-sm text-ink/75">
              {t('settings.newPerDayHint')}
            </p>
          </div>
          <div className="space-y-1">
            <label className="flex min-h-11 items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={settings.transcription}
                onChange={(e) => void persist({ transcription: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-cobalt"
              />
              {t('settings.transcription')}
            </label>
            <p className="text-sm text-ink/75">{t('settings.transcriptionNotice')}</p>
            {!transcriptionSupported && (
              <p className="text-sm font-semibold text-warning">
                {t('settings.transcriptionUnsupported')}
              </p>
            )}
          </div>
        </Card>
        <Card>
          <BackupSection />
        </Card>
        <Card
          as="section"
          aria-labelledby="credits-title"
          className="space-y-1 text-sm text-ink/75"
        >
          <h2 id="credits-title" className="text-base leading-snug font-extrabold text-ink">
            {t('settings.creditsTitle')}
          </h2>
          <p>{t('settings.creditsVoices')}</p>
          <p>{t('settings.creditsVocabulary')}</p>
          <p>{t('settings.creditsFonts')}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
            {CREDIT_LINKS.map(({ key, href }) => (
              <li key={key}>
                <a href={href} target="_blank" rel="noreferrer" className={LINK_CLASS}>
                  {t(key)}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
