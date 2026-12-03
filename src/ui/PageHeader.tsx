import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useSettings } from '../app/settings/SettingsProvider';
import type { Activity } from '../domain/types';
import { Chip } from './Chip';
import { IconSettings } from './icons';
import { skillTheme } from './skills';

export type HeaderSkill = Activity | 'vocabulary' | 'mock';

interface PageHeaderProps {
  /** hero: cobalt with the azulejo (Home and Practice only); compact: white, every other screen. */
  variant: 'hero' | 'compact';
  title: string;
  subtitle?: ReactNode;
  /** Adds a 6 px strip of the skill's accent (cobalt for vocabulary and mock exams). */
  skill?: HeaderSkill;
  /** Compact only: where the screen sits, e.g. «Reading · Part 1». */
  crumb?: string;
  /** Compact only: small labels under the title (task type, questions, level). */
  chips?: string[];
}

function colours(skill: HeaderSkill): { strip: string; accent: string } {
  if (skill === 'vocabulary' || skill === 'mock')
    return { strip: 'bg-cobalt', accent: 'text-cobalt' };
  return skillTheme(skill);
}

function SettingsLink({ className }: { className: string }) {
  const { t } = useTranslation();
  // On Settings itself the gear would only link to the page that is open.
  const { pathname } = useLocation();
  if (pathname === '/settings') return null;
  return (
    <Link
      to="/settings"
      aria-label={t('nav.settings')}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${className}`}
    >
      <IconSettings className="h-6 w-6" />
    </Link>
  );
}

// `page-bleed` (index.css) cancels the padding of AppLayout's <main> so the header runs edge to
// edge, under the notch too; its own top padding keeps the content clear of the status bar.

/** The screen's header. It renders the screen's only <h1>. */
export function PageHeader({ variant, title, subtitle, skill, crumb, chips }: PageHeaderProps) {
  const { t } = useTranslation();
  const { settings, loaded } = useSettings();
  const theme = skill ? colours(skill) : null;
  const strip = theme && <div data-part="strip" className={`h-1.5 ${theme.strip}`} />;

  if (variant === 'hero') {
    return (
      <header className="page-bleed bg-cobalt">
        {strip}
        <div className="azulejo page-x pt-4 pb-8 text-white">
          <div className="flex items-center justify-between gap-2">
            <span className="font-narrow text-lg font-bold">MrtIAcher</span>
            <span className="flex items-center gap-1">
              {loaded && (
                <span className="rounded-lg bg-saffron px-2 py-0.5 text-sm font-extrabold text-ink">
                  <span className="sr-only">{t('settings.targetLevel')}: </span>
                  {settings.targetLevel}
                </span>
              )}
              <SettingsLink className="-mr-2 text-white hover:bg-white/10 focus-visible:outline-white" />
            </span>
          </div>
          <h1 className="mt-3 font-serif text-3xl leading-tight font-normal break-words">
            {title}
          </h1>
          {subtitle && <div className="mt-1 text-white/85">{subtitle}</div>}
        </div>
      </header>
    );
  }

  return (
    <header className="page-bleed bg-surface">
      {strip}
      <div className="page-x border-b border-line bg-surface pt-3 pb-3 text-ink">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 pt-1">
            {crumb && (
              <p className={`text-xs font-extrabold ${theme?.accent ?? 'text-cobalt'}`}>{crumb}</p>
            )}
            <h1 className="font-serif text-2xl leading-tight font-normal break-words">{title}</h1>
          </div>
          <SettingsLink className="-mr-2 text-ink hover:bg-canvas" />
        </div>
        {subtitle && <div className="mt-1 text-sm">{subtitle}</div>}
        {chips && chips.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {chips.map((chip, i) => (
              <li key={`${i}:${chip}`}>
                <Chip>{chip}</Chip>
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
  );
}
