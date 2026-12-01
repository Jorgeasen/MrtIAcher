import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { initI18n } from '../i18n';

// The PWA virtual module only exists in the Vite build; tests get a no-update stub.
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, () => {}],
    offlineReady: [false, () => {}],
    updateServiceWorker: () => Promise.resolve(),
  }),
}));

beforeEach(async () => {
  await initI18n('en');
});

afterEach(() => {
  cleanup();
  window.location.hash = '';
});
