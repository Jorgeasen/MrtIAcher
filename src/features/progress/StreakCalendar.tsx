import { useTranslation } from 'react-i18next';
import { lastDays } from './progressHelpers';
import type { ProgressView } from './useProgress';

type Ready = Extract<ProgressView, { phase: 'ready' }>;

/** The streak and the last 4 weeks (28 local days) with the practised days marked. */
export function StreakCalendar({ view }: { view: Ready }) {
  const { t, i18n } = useTranslation();
  const days = lastDays(view.now, 28);
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-semibold">{t('progress.streak.title')}</h2>
      <p>
        {view.streak > 0
          ? t('progress.streak.days', { count: view.streak })
          : t('progress.streak.none')}
      </p>
      <ul aria-label={t('progress.streak.calendar')} className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const practised = view.days.has(day);
          const label = new Date(day).toLocaleDateString(i18n.language, {
            day: 'numeric',
            month: 'short',
          });
          const state = t(practised ? 'progress.streak.practised' : 'progress.streak.notPractised');
          return (
            <li
              key={day}
              aria-label={`${label}: ${state}`}
              className={`flex h-8 items-center justify-center rounded text-xs ${
                practised ? 'bg-green-700 font-semibold text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <span aria-hidden="true">{new Date(day).getDate()}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
