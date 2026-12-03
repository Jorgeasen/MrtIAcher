import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { initI18n } from '../i18n';
import { renderApp } from '../test/renderApp';
import { NAV_ITEMS } from './routes';

describe('AppLayout', () => {
  it('shows one nav link per NAV_ITEMS entry', () => {
    renderApp();
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getAllByRole('link')).toHaveLength(NAV_ITEMS.length);
  });

  it('navigates to a section that has no content yet', async () => {
    const user = userEvent.setup();
    renderApp();
    const nav = screen.getByRole('navigation');
    await user.click(within(nav).getByRole('link', { name: 'Writing' }));
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Writing' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('redirects unknown routes to home', () => {
    window.location.hash = '#/nope';
    renderApp();
    expect(screen.getByRole('heading', { level: 1, name: 'MrtIAcher' })).toBeInTheDocument();
  });

  it('sets the html lang attribute and follows language changes', async () => {
    renderApp();
    expect(document.documentElement.lang).toBe('en');
    await act(async () => {
      await initI18n('es');
    });
    expect(document.documentElement.lang).toBe('es');
  });

  it('shows the storage warning only when storage is not persistent', () => {
    const { unmount } = renderApp({ persistent: true });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    unmount();
    renderApp({ persistent: false });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});
