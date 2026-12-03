import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/buttonClass';
import { Card } from '../../ui/Card';
import { PageHeader } from '../../ui/PageHeader';
import { AbandonButton } from './AbandonButton';
import { canComposeMock, mockPath } from './mockHelpers';
import { MockList } from './MockList';
import { useOpenMock } from './useMockExam';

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
    <div>
      <PageHeader variant="compact" title={t('mock.title')} skill="mock" />
      <div className="space-y-4">
        <Card as="section" className="space-y-2">
          <p>{t('mock.intro')}</p>
          <ul className="list-disc space-y-1 pl-5 marker:text-cobalt">
            <li>{t('mock.writtenPart')}</li>
            <li>{t('mock.oralPart')}</li>
          </ul>
        </Card>
        {view.phase === 'loading' && <p>{t('practice.loading')}</p>}
        {view.phase === 'error' && (
          <p role="alert" className="font-semibold text-danger">
            {t('practice.loadError')}
          </p>
        )}
        {failed && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t('mock.saveError')}
          </p>
        )}
        {open && (
          <Card as="section" elevated className="space-y-3">
            <p>
              {t('mock.inProgress', {
                date: new Date(open.startedAt).toLocaleDateString(i18n.language),
              })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link to={mockPath(open.id)} className={buttonClass('primary')}>
                {t('mock.continue')}
              </Link>
              <AbandonButton onConfirm={() => void abandon(open)} />
            </div>
          </Card>
        )}
        {view.phase === 'ready' && !open && (
          <div className="space-y-2">
            <Button disabled={busy || !hasContent} onClick={() => void onStart()}>
              {busy ? t('mock.starting') : t('mock.start')}
            </Button>
            {!hasContent && <p className="text-sm text-ink/75">{t('mock.noContent')}</p>}
          </div>
        )}
        <MockList key={open?.id ?? 'none'} />
      </div>
    </div>
  );
}
