import { Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavigationType, Outlet, useLocation, useNavigationType } from 'react-router';
import { IconSettings } from '../ui/icons';
import { activeNav } from './activeNav';
import { NAV_ITEMS } from './routes';
import { useTypingOnMobile } from './useTypingOnMobile';

// Mobile: icon over label in a fixed bottom bar. md+: icon beside label in the sidebar.
const ITEM =
  'relative min-h-16 flex-col items-center justify-center gap-0.5 px-1 py-1 text-center text-xs leading-tight md:min-h-0 md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:py-2.5 md:text-left md:text-base';
const IDLE = 'font-semibold text-ink/75 hover:text-cobalt md:hover:bg-canvas';
const ACTIVE = 'font-extrabold text-cobalt md:bg-canvas';

/** Active is shown by colour, weight and a bar (top on mobile, left on md+), never colour alone. */
function ActiveMark() {
  return (
    <>
      <span
        aria-hidden="true"
        className="absolute inset-x-3 top-0 h-1 rounded-b-full bg-cobalt md:hidden"
      />
      <span
        aria-hidden="true"
        className="absolute inset-y-2 left-0 hidden w-1 rounded-r-full bg-cobalt md:block"
      />
    </>
  );
}

/**
 * The app shell: five destinations in a fixed bottom bar on phones and a sidebar from md up.
 * It has no title of its own: each screen renders its header (PageHeader, or its own h1).
 *
 * `main` pads the screen's content with `page-main` (index.css): --page-pad plus the safe-area
 * insets, and at the bottom the bar's height plus the home indicator. PageHeader cancels it with
 * `page-bleed`, so both read the same variables.
 */
export function AppLayout() {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const typing = useTypingOnMobile();
  const current = activeNav(pathname);
  const onSettings = pathname === '/settings';
  useEffect(() => {
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  // Forward navigation opens a page at the top; back/forward keep the browser's position.
  useEffect(() => {
    if (navType !== NavigationType.Pop) window.scrollTo(0, 0);
  }, [pathname, navType]);

  return (
    <div className="min-h-screen bg-canvas text-ink md:flex">
      <a
        href="#main"
        onClick={(event) => {
          // HashRouter owns the hash: focus main instead of letting "#main" replace the route.
          event.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-cobalt focus:px-4 focus:py-2 focus:font-extrabold focus:text-white"
      >
        {t('nav.skipToContent')}
      </a>
      <div
        data-part="sidebar"
        className="md:sticky md:top-0 md:flex md:h-screen md:w-[calc(14rem+env(safe-area-inset-left))] md:shrink-0 md:flex-col md:border-r md:border-line md:bg-surface md:pt-[env(safe-area-inset-top)] md:pb-[env(safe-area-inset-bottom)] md:pl-[env(safe-area-inset-left)]"
      >
        <p className="hidden px-5 pt-5 pb-3 font-narrow text-xl font-bold text-cobalt md:block">
          MrtIAcher
        </p>
        <nav
          aria-label={t('nav.label')}
          hidden={typing}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:static md:border-t-0 md:bg-transparent md:px-2 md:pb-0"
        >
          <ul className="grid grid-cols-5 md:flex md:flex-col md:gap-1">
            {NAV_ITEMS.map(({ path, labelKey, icon: Icon }) => {
              const active = current === path;
              return (
                <li key={path} className="min-w-0">
                  <Link
                    to={path}
                    aria-current={active ? 'page' : undefined}
                    className={`flex ${ITEM} ${active ? ACTIVE : IDLE}`}
                  >
                    {active && <ActiveMark />}
                    <Icon className="h-6 w-6 shrink-0" />
                    <span className="max-w-full break-words">{t(labelKey)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Link
          to="/settings"
          aria-current={onSettings ? 'page' : undefined}
          className={`hidden md:mx-2 md:mt-auto md:mb-4 md:flex ${ITEM} ${onSettings ? ACTIVE : IDLE}`}
        >
          {onSettings && <ActiveMark />}
          <IconSettings className="h-6 w-6 shrink-0" />
          <span>{t('nav.settings')}</span>
        </Link>
      </div>
      <main id="main" tabIndex={-1} className="page-main min-w-0 flex-1 focus:outline-none">
        <Suspense fallback={<p>{t('practice.loading')}</p>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
