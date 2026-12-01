import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { NAV_ITEMS } from './routes';

describe('AppLayout', () => {
  it('shows one nav link per NAV_ITEMS entry', () => {
    render(<App />);
    const nav = screen.getByRole('navigation');
    expect(within(nav).getAllByRole('link')).toHaveLength(NAV_ITEMS.length);
  });

  it('navigates to a coming-soon page', async () => {
    const user = userEvent.setup();
    render(<App />);
    const nav = screen.getByRole('navigation');
    await user.click(within(nav).getByRole('link', { name: 'nav.reading' }));
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'nav.reading' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('redirects unknown routes to home', () => {
    window.location.hash = '#/nope';
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'MrtIAcher' })).toBeInTheDocument();
  });
});
