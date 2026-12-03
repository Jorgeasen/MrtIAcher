import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { MockExam } from '../../data/mockExams';
import type { ActivityOutcome } from '../../domain/scoring';
import { ACTIVITIES } from '../../domain/types';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { LINK_CLASS } from '../../ui/linkClass';
import { gradingPath, useOutcomeLabel } from './mockResultHelpers';
import { useMockResult } from './useMockResult';

/** The mean keeps its two decimals (6.45 is not 6.5). */
function formatMean(language: string, mean: number): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(mean);
}

const OUTCOME_CLASS: Record<ActivityOutcome, string> = {
  passed: 'font-extrabold text-success',
  failed: 'font-extrabold text-danger',
  absent: 'font-extrabold text-danger',
  pending: 'text-ink/75',
};

const OUTCOME_SYMBOL: Record<ActivityOutcome, string> = {
  passed: '✓',
  failed: '✗',
  absent: '–',
  pending: '–',
};

/** The five activities of a mock exam with their marks, the mean and the outcome. */
export function MockResult({ mock }: { mock: MockExam }) {
  const { t, i18n } = useTranslation();
  const outcomeLabel = useOutcomeLabel();
  const view = useMockResult(mock);

  if (view.phase === 'loading') return <p>{t('practice.loading')}</p>;
  if (view.phase === 'error') {
    return (
      <p role="alert" className="font-semibold text-danger">
        {t('practice.loadError')}
      </p>
    );
  }
  const { result, attempts, ctx } = view;

  return (
    <Card as="section" elevated className="space-y-2">
      <h2 className="text-lg leading-snug font-extrabold">{t('mock.result.title')}</h2>
      <table className="w-full text-left">
        <thead>
          <tr className="text-sm text-ink/75">
            <th scope="col" className="py-1 pr-2 font-normal">
              {t('mock.result.activity')}
            </th>
            <th scope="col" className="py-1 pr-2 font-normal">
              {t('mock.result.mark')}
            </th>
            <th scope="col" className="py-1 font-normal">
              <span className="sr-only">{t('mock.result.passMark')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ACTIVITIES.map((activity) => {
            const { mark, outcome } = result.activities[activity];
            const path =
              mark === 'pending' ? gradingPath(mock, activity, attempts, ctx) : undefined;
            return (
              <tr key={activity} className="border-t border-line">
                <th scope="row" className="py-1.5 pr-2 font-narrow font-bold">
                  {t(`nav.${activity}`)}
                </th>
                <td className="py-1.5 pr-2">
                  {typeof mark === 'number' ? (
                    formatMark(i18n.language, mark)
                  ) : mark === 'absent' ? (
                    t('mock.result.absent')
                  ) : path ? (
                    <Link to={path} className={LINK_CLASS}>
                      {t('mock.result.grade')}
                    </Link>
                  ) : (
                    t('mock.result.pending')
                  )}
                </td>
                <td className="py-1.5">
                  <span
                    aria-label={t(`mock.result.activityOutcome.${outcome}`)}
                    className={OUTCOME_CLASS[outcome]}
                  >
                    {OUTCOME_SYMBOL[outcome]}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-line pt-2 font-extrabold">
        {result.mean !== null &&
          `${t('mock.result.mean')}: ${formatMean(i18n.language, result.mean)} · `}
        {outcomeLabel(result.outcome)}
      </p>
    </Card>
  );
}
