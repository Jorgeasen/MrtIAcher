import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { HomePage } from '../features/home/HomePage';
import { ComingSoon } from '../features/placeholder/ComingSoon';
import { SettingsPage } from '../features/settings/SettingsPage';
import { AppLayout } from './AppLayout';
import { NAV_ITEMS } from './routes';

const COMING_SOON_ITEMS = NAV_ITEMS.filter((i) => i.path !== '/' && i.path !== '/settings');

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="settings" element={<SettingsPage />} />
          {COMING_SOON_ITEMS.map((item) => (
            <Route key={item.path} path={item.path.slice(1)} element={<ComingSoon />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
