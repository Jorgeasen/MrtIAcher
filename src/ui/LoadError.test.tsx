import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { LoadError } from './LoadError';

afterEach(() => vi.unstubAllGlobals());

it('retries on the first press', async () => {
  const onRetry = vi.fn();
  render(<LoadError onRetry={onRetry} />);
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('offers a reload when shown again after a failed retry', async () => {
  const onRetry = vi.fn();
  const reload = vi.fn();
  vi.stubGlobal('location', { ...window.location, reload });
  const first = render(<LoadError onRetry={onRetry} />);
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  first.unmount();
  render(<LoadError onRetry={onRetry} />);
  await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
  expect(reload).toHaveBeenCalledTimes(1);
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('labels the buttons in Spanish', async () => {
  const { initI18n } = await import('../i18n');
  await initI18n('es');
  const first = render(<LoadError onRetry={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  first.unmount();
  render(<LoadError onRetry={() => {}} />);
  expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument();
});
