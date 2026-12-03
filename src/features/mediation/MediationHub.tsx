import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { useRepositories } from '../../data/RepositoryProvider';
import { latestMediation } from '../../domain/progress/marks';
import { SkillFrame } from '../../ui/SkillFrame';
import { skillTheme } from '../../ui/skills';
import { buildMarkContext } from '../progress/markContext';
import { MediationMark } from './MediationMark';

/** Completed attempts read to find the latest graded mediation of each kind. */
const LOOKBACK = 100;

type Latest =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'ready'; oral: number | undefined; written: number | undefined };

/**
 * Mediation is practised inside Writing (written) and Speaking (oral); this page links to both and
 * shows the latest orientative mediation mark.
 */
export function MediationHub() {
  const { t } = useTranslation();
  const content = useContent();
  const { attempts } = useRepositories();
  const { settings } = useSettings();
  const [latest, setLatest] = useState<Latest>({ phase: 'loading' });

  useEffect(() => {
    let active = true;
    Promise.all([
      attempts.listRecent('speaking', LOOKBACK),
      attempts.listRecent('writing', LOOKBACK),
    ]).then(
      ([speaking, writing]) => {
        if (!active) return;
        const { oral, written } = latestMediation(
          [...speaking, ...writing],
          buildMarkContext(settings.targetLevel, content),
        );
        setLatest({ phase: 'ready', oral, written });
      },
      (error: unknown) => {
        console.error('Could not load the mediation marks', error);
        if (active) setLatest({ phase: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [attempts, content, settings.targetLevel]);

  const row = (bg: string) =>
    `flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3 text-ink ${bg}`;

  return (
    <SkillFrame title={t('nav.mediation')} subtitle={t('mediation.intro')}>
      <div className="grid gap-2 sm:grid-cols-2">
        <Link to="/writing" className={row(skillTheme('writing').bg)}>
          <span className="min-w-0">
            <span className="block font-narrow text-lg font-bold">{t('mediation.written')}</span>
            <span className="block text-sm">{t('mediation.writtenHint')}</span>
          </span>
          <span aria-hidden="true" className="ml-auto text-xl font-extrabold opacity-60">
            ›
          </span>
        </Link>
        <Link to="/speaking" className={row(skillTheme('speaking').bg)}>
          <span className="min-w-0">
            <span className="block font-narrow text-lg font-bold">{t('mediation.oral')}</span>
            <span className="block text-sm">{t('mediation.oralHint')}</span>
          </span>
          <span aria-hidden="true" className="ml-auto text-xl font-extrabold opacity-60">
            ›
          </span>
        </Link>
      </div>
      {latest.phase === 'loading' && <p>{t('practice.loading')}</p>}
      {latest.phase === 'error' && (
        <p role="alert" className="font-semibold text-danger">
          {t('practice.loadError')}
        </p>
      )}
      {latest.phase === 'ready' && (
        <MediationMark
          level={settings.targetLevel}
          oral={latest.oral}
          written={latest.written}
          showOral
        />
      )}
    </SkillFrame>
  );
}
