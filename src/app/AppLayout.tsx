import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router';
import { NAV_ITEMS } from './routes';

export function AppLayout() {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 md:flex-row">
      <header className="border-b border-slate-200 bg-white md:hidden">
        <p className="px-4 py-3 text-lg font-semibold">MrtIAcher</p>
      </header>
      <nav
        aria-label={t('nav.label')}
        className="overflow-x-auto border-b border-slate-200 bg-white md:w-56 md:shrink-0 md:overflow-x-visible md:border-r md:border-b-0"
      >
        <p className="hidden px-4 py-4 text-lg font-semibold md:block">MrtIAcher</p>
        <ul className="flex gap-1 p-2 md:flex-col">
          {NAV_ITEMS.map((item) => (
            <li key={item.path} className="shrink-0">
              <NavLink
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `block rounded px-3 py-2 text-sm whitespace-nowrap ${
                    isActive ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                {t(item.labelKey)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <main className="min-w-0 flex-1 p-4">
        <Outlet />
      </main>
    </div>
  );
}
