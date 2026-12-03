import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Activity } from '../../domain/types';
import { PageHeader } from '../../ui/PageHeader';
import { skillTheme } from '../../ui/skills';

const ACTIVITIES: Activity[] = ['reading', 'listening', 'writing', 'speaking', 'mediation'];

export function PracticeHub() {
  const { t } = useTranslation();
  return (
    <div>
      <PageHeader variant="hero" title={t('nav.practice')} />
      <ul className="flex flex-col gap-2 px-4 py-4">
        {ACTIVITIES.map((activity) => (
          <li key={activity}>
            <Link
              to={`/${activity}`}
              className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3 text-ink ${skillTheme(activity).bg}`}
            >
              <span className="min-w-0">
                <span className="block font-narrow text-lg font-bold">{t(`nav.${activity}`)}</span>
                <span className="block text-sm font-normal">{t(`practiceHub.${activity}`)}</span>
              </span>
              <span aria-hidden="true" className="ml-auto text-xl font-extrabold opacity-60">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
