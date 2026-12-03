import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { useRepositories } from '../../data/RepositoryProvider';
import { latestMediation } from '../../domain/progress/marks';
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

  const card = 'block space-y-1 rounded border border-slate-300 bg-white p-3 hover:bg-slate-100';

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">{t('nav.mediation')}</h1>
        <p className="text-sm text-slate-600">{t('mediation.intro')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link to="/writing" className={card}>
          <span className="block font-semibold text-indigo-700">{t('mediation.written')}</span>
          <span className="block text-sm text-slate-600">{t('mediation.writtenHint')}</span>
        </Link>
        <Link to="/speaking" className={card}>
          <span className="block font-semibold text-indigo-700">{t('mediation.oral')}</span>
          <span className="block text-sm text-slate-600">{t('mediation.oralHint')}</span>
        </Link>
      </div>
      {latest.phase === 'loading' && <p>{t('practice.loading')}</p>}
      {latest.phase === 'error' && <p role="alert">{t('practice.loadError')}</p>}
      {latest.phase === 'ready' && (
        <MediationMark
          level={settings.targetLevel}
          oral={latest.oral}
          written={latest.written}
          showOral
        />
      )}
    </div>
  );
}
