import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { ACTIVITIES, type Activity } from '../../domain/types';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { LINK_CLASS } from '../../ui/linkClass';
import type { ProgressView } from './useProgress';

type Ready = Extract<ProgressView, { phase: 'ready' }>;

const DAY = 86_400_000;
const WEEKS = 8;
const W = 320;
const H = 190;
const LEFT = 26;
const RIGHT = 8;
const TOP = 8;
const BOTTOM = 24;

/**
 * The skill's accent colour (as Tailwind stroke and fill classes) and a clearly different line per
 * activity (solid, long dash, dotted, dash-dot, short dash), so they differ even without colour
 * vision. Reading and writing have close colours: one is solid and the other dotted.
 */
const STYLE: Record<Activity, { stroke: string; fill: string; dash?: string }> = {
  reading: { stroke: 'stroke-skill-reading-accent', fill: 'fill-skill-reading-accent' },
  listening: {
    stroke: 'stroke-skill-listening-accent',
    fill: 'fill-skill-listening-accent',
    dash: '9 4',
  },
  writing: {
    stroke: 'stroke-skill-writing-accent',
    fill: 'fill-skill-writing-accent',
    dash: '0.5 4',
  },
  speaking: {
    stroke: 'stroke-skill-speaking-accent',
    fill: 'fill-skill-speaking-accent',
    dash: '8 3 2 3',
  },
  mediation: {
    stroke: 'stroke-skill-mediation-accent',
    fill: 'fill-skill-mediation-accent',
    dash: '4 3',
  },
};

/** Marks over the last weeks: one SVG line per activity plus a data table as alternative. */
export function MarkChart({ view }: { view: Ready }) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const from = view.now - WEEKS * 7 * DAY;
  const rule = view.ctx.spec.passRule;
  const series = ACTIVITIES.map((activity) => ({
    activity,
    points: view.history[activity].filter((p) => p.at >= from && p.at <= view.now),
  }));
  const rows = series
    .flatMap((s) => s.points.map((p) => ({ activity: s.activity, ...p })))
    .sort((a, b) => a.at - b.at);
  const date = (at: number) =>
    new Date(at).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
  const x = (at: number) => LEFT + ((at - from) / (view.now - from)) * (W - LEFT - RIGHT);
  const y = (mark: number) => TOP + (1 - mark / rule.scale) * (H - TOP - BOTTOM);
  const title = t('progress.chart.title', { weeks: WEEKS });

  return (
    <Card as="section" className="space-y-2">
      <h2 className="text-lg leading-snug font-extrabold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-ink/75">{t('progress.chart.empty')}</p>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            width="100%"
            role="img"
            aria-labelledby={titleId}
            className="h-auto max-w-full"
          >
            <title id={titleId}>{title}</title>
            {[0, rule.minPerActivity, rule.minMean, rule.scale].map((value) => {
              const reference = value === rule.minPerActivity || value === rule.minMean;
              return (
                <g key={value}>
                  <line
                    x1={LEFT}
                    x2={W - RIGHT}
                    y1={y(value)}
                    y2={y(value)}
                    className={reference ? 'stroke-cobalt' : 'stroke-line'}
                    strokeDasharray={reference ? '4 2' : undefined}
                    strokeWidth={1}
                  />
                  <text
                    x={LEFT - 4}
                    y={y(value) + 3}
                    textAnchor="end"
                    fontSize="9"
                    className="fill-ink"
                  >
                    {formatMark(i18n.language, value)}
                  </text>
                </g>
              );
            })}
            <text x={LEFT} y={H - 8} fontSize="9" className="fill-ink">
              {date(from)}
            </text>
            <text x={W - RIGHT} y={H - 8} fontSize="9" className="fill-ink" textAnchor="end">
              {date(view.now)}
            </text>
            {series.map(({ activity, points }) => (
              <g key={activity} aria-hidden="true" data-activity={activity}>
                {points.length > 1 && (
                  <polyline
                    fill="none"
                    className={STYLE[activity].stroke}
                    strokeWidth={2}
                    strokeDasharray={STYLE[activity].dash}
                    strokeLinecap="round"
                    points={points.map((p) => `${x(p.at)},${y(p.mark)}`).join(' ')}
                  />
                )}
                {points.map((p) => (
                  <circle
                    key={p.at}
                    cx={x(p.at)}
                    cy={y(p.mark)}
                    r={3}
                    className={STYLE[activity].fill}
                  />
                ))}
              </g>
            ))}
          </svg>
          <ul
            aria-label={t('progress.chart.legend')}
            className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
          >
            {ACTIVITIES.map((activity) => (
              <li key={activity} className="flex items-center gap-1">
                <svg width="22" height="8" aria-hidden="true">
                  <line
                    x1="0"
                    x2="22"
                    y1="4"
                    y2="4"
                    className={STYLE[activity].stroke}
                    strokeWidth={2}
                    strokeDasharray={STYLE[activity].dash}
                    strokeLinecap="round"
                  />
                </svg>
                {t(`nav.${activity}`)}
              </li>
            ))}
          </ul>
          <details>
            <summary className={`cursor-pointer ${LINK_CLASS}`}>
              {t('progress.chart.table')}
            </summary>
            <table className="mt-2 w-full text-left text-sm">
              <thead>
                <tr className="text-ink/75">
                  <th scope="col" className="py-1 pr-2 font-normal">
                    {t('progress.chart.date')}
                  </th>
                  <th scope="col" className="py-1 pr-2 font-normal">
                    {t('mock.result.activity')}
                  </th>
                  <th scope="col" className="py-1 font-normal">
                    {t('mock.result.mark')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.activity}-${r.at}`} className="border-t border-line">
                    <td className="py-1 pr-2">{date(r.at)}</td>
                    <td className="py-1 pr-2">{t(`nav.${r.activity}`)}</td>
                    <td className="py-1">{formatMark(i18n.language, r.mark)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </Card>
  );
}
