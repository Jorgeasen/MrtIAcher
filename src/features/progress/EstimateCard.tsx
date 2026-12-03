import { useTranslation } from 'react-i18next';
import type { Activity } from '../../domain/types';
import { ACTIVITIES } from '../../domain/types';
import { formatMark } from '../../ui/formatMark';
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
    <section className="space-y-2">
      <h2 className="text-xl font-semibold">
        {t('progress.estimate.title', { level: view.level })}
      </h2>
      {view.attemptCount === 0 ? (
        <p className="text-slate-600">{t('progress.estimate.empty')}</p>
      ) : (
        <>
          <p className="font-semibold">
            {t('progress.estimate.today', { outcome: outcomeLabel(result.outcome) })}
          </p>
          {back && <p>{t(BACK_LABEL[back.kind], { activity: name(back.activity) })}</p>}
          <table className="w-full text-left">
            <thead>
              <tr className="text-sm text-slate-600">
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
                  <tr key={activity} className="border-t border-slate-200">
                    <th scope="row" className="py-1 pr-2 font-normal">
                      {name(activity)}
                      {newerPending[activity] && (
                        <span className="block text-xs text-amber-800">
                          {t('progress.estimate.newerPending')}
                        </span>
                      )}
                    </th>
                    <td className="py-1 pr-2">
                      {typeof mark === 'number'
                        ? formatMark(i18n.language, mark)
                        : untried[activity]
                          ? t('progress.estimate.untried')
                          : t('progress.estimate.pending')}
                    </td>
                    <td className="py-1 pr-2">
                      <Distance mark={mark} target={rule.minPerActivity} />
                    </td>
                    <td className="py-1">
                      <Distance mark={mark} target={rule.minMean} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {result.mean !== null && (
            <p className="text-sm text-slate-600">
              {t('mock.result.mean')}:{' '}
              {new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(
                result.mean,
              )}
            </p>
          )}
        </>
      )}
    </section>
  );
}
