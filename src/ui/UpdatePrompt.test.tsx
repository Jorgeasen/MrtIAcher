import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { UpdatePrompt } from './UpdatePrompt';

const state = vi.hoisted(() => ({
  needRefresh: false,
  update: () => {},
}));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [state.needRefresh, () => {}],
    offlineReady: [false, () => {}],
    updateServiceWorker: state.update,
  }),
}));

beforeEach(() => {
  state.needRefresh = false;
  state.update = vi.fn();
});

it('renders nothing when there is no update', () => {
  const { container } = render(<UpdatePrompt />);
  expect(container).toBeEmptyDOMElement();
});

it('offers the update and reloads through the service worker', async () => {
  state.needRefresh = true;
  const user = userEvent.setup();
  render(<UpdatePrompt />);
  expect(screen.getByText('New version')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Update' }));
  expect(state.update).toHaveBeenCalledWith(true);
});
