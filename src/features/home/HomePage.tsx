import { useTranslation } from 'react-i18next';
import { useSettings } from '../../app/settings/SettingsProvider';
import { greetingKey } from '../../domain/calendar';
import { LoadError } from '../../ui/LoadError';
import { PageHeader } from '../../ui/PageHeader';
import { SkillGrid } from './SkillGrid';
import { TodayCard } from './TodayCard';
import { headerFromSettings, useHomeView } from './useHomeView';

// The card rides up over the bottom of the hero: the hero's bottom margin (1rem) plus 1.5rem.
const OVERLAP = 'relative -mt-10';

export function HomePage() {
  const { t } = useTranslation();
  const view = useHomeView();
  // The header reads the settings directly, so the name shows as soon as they load, before the
  // progress data.
  const { settings, loaded } = useSettings();
  const { name, daysLeft } = loaded
    ? headerFromSettings(settings, new Date())
    : { name: undefined, daysLeft: null };

  const greeting = t(`home.greeting.${greetingKey(new Date().getHours())}`);
  const title = name ? t('home.greetingName', { greeting, name }) : greeting;
  const subtitle =
    daysLeft === null
      ? undefined
      : daysLeft === 0
        ? t('home.examToday')
        : t('home.daysLeft', { count: daysLeft });

  return (
    <div>
      <PageHeader variant="hero" title={title} subtitle={subtitle} />
      {view.phase === 'error' ? (
        <LoadError onRetry={view.retry} />
      ) : (
        <div className="space-y-6">
          <div className={OVERLAP}>
            <TodayCard
              data={
                view.phase === 'ready'
                  ? {
                      dueCount: view.dueCount,
                      ...(view.dueRetry ? { dueRetry: view.dueRetry } : {}),
                      focus: view.focus,
                      lastMock: view.lastMock,
                    }
                  : undefined
              }
            />
          </div>
          <SkillGrid
            {...(view.phase === 'ready'
              ? { marks: view.marks, minPerActivity: view.minPerActivity }
              : {})}
          />
        </div>
      )}
    </div>
  );
}
