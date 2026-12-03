import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { AbandonButton } from './AbandonButton';
import { canComposeMock, mockPath } from './mockHelpers';
import { MockList } from './MockList';
import { useOpenMock } from './useMockExam';

const primary = 'rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60';

/** `/mock`: what a mock exam is, and start one (or continue / abandon the open one). */
export function MockHome() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { view, start, abandon, busy, failed } = useOpenMock();
  const open = view.phase === 'ready' ? view.open : undefined;
  const content = useContent();
  const { settings } = useSettings();
  const hasContent = canComposeMock(settings.targetLevel, content);

  async function onStart() {
    const mock = await start();
    if (mock) void navigate(mockPath(mock.id));
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('mock.title')}</h1>
      <p>{t('mock.intro')}</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>{t('mock.writtenPart')}</li>
        <li>{t('mock.oralPart')}</li>
      </ul>
      {view.phase === 'loading' && <p>{t('practice.loading')}</p>}
      {view.phase === 'error' && <p role="alert">{t('practice.loadError')}</p>}
      {failed && (
        <p role="alert" className="text-sm text-red-700">
          {t('mock.saveError')}
        </p>
      )}
      {open && (
        <section className="space-y-3 rounded border border-slate-300 bg-white p-3">
          <p>
            {t('mock.inProgress', {
              date: new Date(open.startedAt).toLocaleDateString(i18n.language),
            })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to={mockPath(open.id)} className={primary}>
              {t('mock.continue')}
            </Link>
            <AbandonButton onConfirm={() => void abandon(open)} />
          </div>
        </section>
      )}
      {view.phase === 'ready' && !open && (
        <div className="space-y-2">
          <button
            type="button"
            className={primary}
            disabled={busy || !hasContent}
            onClick={() => void onStart()}
          >
            {busy ? t('mock.starting') : t('mock.start')}
          </button>
          {!hasContent && <p className="text-sm text-slate-600">{t('mock.noContent')}</p>}
        </div>
      )}
      <MockList key={open?.id ?? 'none'} />
    </div>
  );
}
