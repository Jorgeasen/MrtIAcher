import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '../i18n';
import { renderApp } from '../test/renderApp';
import { NAV_ITEMS } from './routes';

describe('AppLayout', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const nav = () => screen.getByRole('navigation', { name: 'Main navigation' });
  const current = () =>
    within(nav())
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
      .map((link) => link.textContent);

  it('shows the five destinations', () => {
    renderApp();
    const links = within(nav()).getAllByRole('link');
    expect(NAV_ITEMS).toHaveLength(5);
    expect(links.map((link) => link.textContent)).toEqual([
      'Home',
      'Practice',
      'Words',
      'Mock exam',
      'Progress',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '#/',
      '#/practice',
      '#/vocabulary',
      '#/mock',
      '#/progress',
    ]);
    expect(current()).toEqual(['Home']);
  });

  it('marks Practice inside a skill and nothing on Settings', async () => {
    window.location.hash = '#/speaking/section';
    const { unmount } = renderApp();
    await waitFor(() => expect(current()).toEqual(['Practice']));
    unmount();
    window.location.hash = '#/settings';
    renderApp();
    expect(current()).toEqual([]);
  });

  it('goes to a skill through Practice and keeps Practice marked', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(within(nav()).getByRole('link', { name: 'Practice' }));
    await user.click(screen.getByRole('link', { name: /^Writing/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Writing' })).toBeInTheDocument();
    expect(current()).toEqual(['Practice']);
  });

  describe('while typing', () => {
    function fakeMatchMedia(matches: boolean) {
      vi.stubGlobal(
        'matchMedia',
        vi.fn((query: string) => ({
          matches,
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      );
    }

    function TypingProbe() {
      return (
        <>
          <textarea aria-label="Answer" />
          <input type="checkbox" aria-label="Tick" />
        </>
      );
    }

    it('hides the bottom bar while a text field has the focus on a phone', async () => {
      fakeMatchMedia(true);
      const user = userEvent.setup();
      render(<TypingProbe />);
      renderApp();
      expect(nav()).toBeVisible();
      await user.click(screen.getByLabelText('Answer'));
      expect(screen.queryByRole('navigation', { name: 'Main navigation' })).toBeNull();
      await user.click(screen.getByLabelText('Tick'));
      expect(nav()).toBeVisible();
    });

    it('keeps the navigation from md up', async () => {
      fakeMatchMedia(false);
      const user = userEvent.setup();
      render(<TypingProbe />);
      renderApp();
      await user.click(screen.getByLabelText('Answer'));
      expect(nav()).toBeVisible();
    });
  });

  it('has a skip link to the main region as the first focusable element', async () => {
    const user = userEvent.setup();
    renderApp();
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    await user.tab();
    expect(skip).toHaveFocus();
    await user.click(skip);
    expect(screen.getByRole('main')).toHaveFocus();
    expect(window.location.hash).not.toBe('#main');
  });

  describe('scroll reset', () => {
    it('scrolls to the top on a forward navigation and not on back', async () => {
      const scrollTo = vi.fn();
      vi.stubGlobal('scrollTo', scrollTo);
      const user = userEvent.setup();
      renderApp();
      scrollTo.mockClear();
      await user.click(within(nav()).getByRole('link', { name: 'Practice' }));
      expect(scrollTo).toHaveBeenCalledWith(0, 0);
      scrollTo.mockClear();
      await act(async () => {
        window.history.back();
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      await waitFor(() => expect(current()).toEqual(['Home']));
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });

  it('redirects unknown routes to home', () => {
    window.location.hash = '#/nope';
    renderApp();
    expect(
      screen.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)$/ }),
    ).toBeInTheDocument();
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
    // Home has its own status line while it loads: look for the warning by its text.
    const warning = /not saving data on this device/;
    const { unmount } = renderApp({ persistent: true });
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
    unmount();
    renderApp({ persistent: false });
    expect(screen.getByText(warning)).toHaveAttribute('role', 'status');
  });
});
