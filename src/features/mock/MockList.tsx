import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { MockExam } from '../../data/mockExams';
import { useRepositories } from '../../data/RepositoryProvider';
import type { Level } from '../../domain/types';
import { Card } from '../../ui/Card';
import { LINK_CLASS } from '../../ui/linkClass';
import { mockPath } from './mockHelpers';
import { useOutcomeLabel } from './mockResultHelpers';
import { useMockResult } from './useMockResult';

function MockRow({ mock }: { mock: MockExam }) {
  const { t, i18n } = useTranslation();
  const outcomeLabel = useOutcomeLabel();
  const view = useMockResult(mock);
  const date = new Date(mock.startedAt).toLocaleDateString(i18n.language);
  const result =
    mock.status === 'abandoned' || view.phase !== 'ready'
      ? undefined
      : outcomeLabel(view.result.outcome);
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0">
      <span>
        <Link to={mockPath(mock.id)} className={LINK_CLASS}>
          {date}
        </Link>{' '}
        <span className="text-sm text-ink/75">{mock.level}</span>
      </span>
      <span className="text-sm text-ink/75">{t(`mock.listStatus.${mock.status}`)}</span>
      {result && <span className="font-extrabold">{result}</span>}
    </li>
  );
}

/** The most recent mock exams (newest first) with date, status and result; each links to its screen. */
export function MockList({ limit = 5, level }: { limit?: number; level?: Level }) {
  const { t } = useTranslation();
  const repos = useRepositories();
  const [state, setState] = useState<
    { phase: 'loading' | 'error' } | { phase: 'ready'; mocks: MockExam[] }
  >({
    phase: 'loading',
  });

  useEffect(() => {
    let active = true;
    repos.mockExams.listRecent(limit, level).then(
      (mocks) => {
        if (active) setState({ phase: 'ready', mocks });
      },
      (error: unknown) => {
        console.error('Could not load the mock exams', error);
        if (active) setState({ phase: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [repos, limit, level]);

  return (
    <section className="space-y-2">
      <h2 className="text-lg leading-snug font-extrabold">{t('mock.listTitle')}</h2>
      {state.phase === 'loading' && <p>{t('practice.loading')}</p>}
      {state.phase === 'error' && (
        <p role="alert" className="font-semibold text-danger">
          {t('practice.loadError')}
        </p>
      )}
      {state.phase === 'ready' &&
        (state.mocks.length === 0 ? (
          <p className="text-ink/75">{t('mock.listEmpty')}</p>
        ) : (
          <Card>
            <ul aria-label={t('mock.listTitle')} className="divide-y divide-line">
              {state.mocks.map((mock) => (
                <MockRow key={mock.id} mock={mock} />
              ))}
            </ul>
          </Card>
        ))}
    </section>
  );
}
