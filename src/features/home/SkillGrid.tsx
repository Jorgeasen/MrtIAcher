import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ACTIVITIES, type Activity } from '../../domain/types';
import { formatMark } from '../../ui/formatMark';
import { MarkBar } from '../../ui/MarkBar';
import { skillTheme } from '../../ui/skills';
import type { HomeMark } from './useHomeView';

interface SkillGridProps {
  /** Estimated mark per skill; undefined while loading. */
  marks?: Record<Activity, HomeMark>;
  minPerActivity?: number;
}

/** «Your skills»: one tile per skill in its colour, with the estimated mark against the pass mark. */
export function SkillGrid({ marks, minPerActivity }: SkillGridProps) {
  const { t, i18n } = useTranslation();
  return (
    <section aria-labelledby="home-skills" className="space-y-2">
      <h2 id="home-skills" className="text-lg font-extrabold">
        {t('home.skills.title')}
      </h2>
      {marks === undefined || minPerActivity === undefined ? (
        <p>{t('common.loading')}</p>
      ) : (
        <ul aria-labelledby="home-skills" className="grid grid-cols-2 gap-2">
          {ACTIVITIES.map((activity) => {
            const mark = marks[activity];
            return (
              <li key={activity} className={activity === 'mediation' ? 'col-span-2' : undefined}>
                <Link
                  to={`/${activity}`}
                  className={`flex h-full min-h-20 flex-col justify-between gap-2 rounded-xl p-3 text-ink ${skillTheme(activity).bg}`}
                >
                  <span className="font-narrow text-lg leading-tight font-bold">
                    {t(`nav.${activity}`)}
                  </span>
                  <MarkBar mark={mark} min={minPerActivity} />
                  {mark !== 'pending' && (
                    <span aria-hidden="true" className="text-xs font-semibold">
                      {typeof mark === 'number'
                        ? t('home.skills.mark', { mark: formatMark(i18n.language, mark) })
                        : t('home.skills.untried')}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
