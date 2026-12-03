import { useTranslation } from 'react-i18next';
import type { Activity } from '../../domain/types';
import { ACTIVITIES } from '../../domain/types';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { MarkBar } from '../../ui/MarkBar';
import { useOutcomeLabel } from '../mock/mockResultHelpers';
import { distanceTo, holdingBack } from './progressHelpers';
import type { ProgressView } from './useProgress';

type Ready = Extract<ProgressView, { phase: 'ready' }>;

function Distance({ mark, target }: { mark: number | string; target: number }) {
  const { t, i18n } = useTranslation();
  // The mark cell already says "Pending"; a dash keeps the table narrow (360 px in Spanish).
  if (typeof mark !== 'number') return <>–</>;
  const missing = distanceTo(mark, target);
  if (missing === 0) {
    return (
      <span role="img" aria-label={t('progress.estimate.reached')}>
        ✓
      </span>
    );
  }
  return <>{`+${formatMark(i18n.language, missing)}`}</>;
}

const BACK_LABEL = {
  low: 'progress.estimate.holdingBack',
  pending: 'progress.estimate.waitingFor',
  untried: 'progress.estimate.notPractised',
} as const;

/** Estimated result of the target level, per activity mark and distance to the pass thresholds. */
export function EstimateCard({ view }: { view: Ready }) {
  const { t, i18n } = useTranslation();
  const outcomeLabel = useOutcomeLabel();
  const { result, newerPending, untried } = view.estimate;
  const rule = view.ctx.spec.passRule;
  const back = holdingBack(result, rule, untried);
  const name = (a: Activity) => t(`nav.${a}`);

  return (
    <Card as="section" elevated className="space-y-2">
      <h2 className="text-lg leading-snug font-extrabold">
        {t('progress.estimate.title', { level: view.level })}
      </h2>
      {view.attemptCount === 0 ? (
        <p className="text-ink/75">{t('progress.estimate.empty')}</p>
      ) : (
        <>
          <p className="font-extrabold">
            {t('progress.estimate.today', { outcome: outcomeLabel(result.outcome) })}
          </p>
          {back && <p>{t(BACK_LABEL[back.kind], { activity: name(back.activity) })}</p>}
          <table className="w-full text-left">
            <thead>
              <tr className="text-sm text-ink/75">
                <th scope="col" className="py-1 pr-2 font-normal">
                  {t('mock.result.activity')}
                </th>
                <th scope="col" className="py-1 pr-2 font-normal">
                  {t('mock.result.mark')}
                </th>
                <th scope="col" className="py-1 pr-2 font-normal">
                  {t('progress.estimate.toValue', {
                    value: formatMark(i18n.language, rule.minPerActivity),
                  })}
                </th>
                <th scope="col" className="py-1 font-normal">
                  {t('progress.estimate.toValue', {
                    value: formatMark(i18n.language, rule.minMean),
                  })}
                </th>
              </tr>
            </thead>
            <tbody>
              {ACTIVITIES.map((activity) => {
                const { mark } = result.activities[activity];
                return (
                  <tr key={activity} className="border-t border-line align-top">
                    <th scope="row" className="py-2 pr-3 font-normal">
                      <span className="block font-narrow font-bold">{name(activity)}</span>
                      {/* The mark and the distances are in the other cells: the bar only draws them. */}
                      <span aria-hidden="true" className="mt-1.5 block">
                        <MarkBar
                          mark={
                            typeof mark === 'number' ? mark : untried[activity] ? null : 'pending'
                          }
                          min={rule.minPerActivity}
                          hidePendingText
                        />
                      </span>
                      {newerPending[activity] && (
                        <span className="mt-1 block text-xs font-semibold text-warning">
                          {t('progress.estimate.newerPending')}
                        </span>
                      )}
                    </th>
                    <td className="py-2 pr-2">
                      {typeof mark === 'number'
                        ? formatMark(i18n.language, mark)
                        : untried[activity]
                          ? t('progress.estimate.untried')
                          : t('progress.estimate.pending')}
                    </td>
                    <td className="py-2 pr-2">
                      <Distance mark={mark} target={rule.minPerActivity} />
                    </td>
                    <td className="py-2">
                      <Distance mark={mark} target={rule.minMean} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {result.mean !== null && (
            <p className="text-sm text-ink/75">
              {t('mock.result.mean')}:{' '}
              {new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(
                result.mean,
              )}
            </p>
          )}
        </>
      )}
    </Card>
  );
}
