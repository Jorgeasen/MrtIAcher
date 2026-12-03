import './fonts.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createRepositories } from '../data/createRepositories';
import { requestPersistentStorage } from '../data/requestPersistentStorage';
import { initI18n } from '../i18n';
import { resolveInitialLanguage } from '../i18n/resolveInitialLanguage';
import { App } from './App';

export async function bootstrap(): Promise<void> {
  const root = document.getElementById('root');
  if (!root) throw new Error('Root element not found');
  const { repos, persistent } = await createRepositories();
  const settings = await repos.settings.get();
  await initI18n(resolveInitialLanguage(settings.uiLanguage, navigator.languages));
  if (persistent) void requestPersistentStorage();
  createRoot(root).render(
    <StrictMode>
      <App repos={repos} persistent={persistent} />
    </StrictMode>,
  );
}
