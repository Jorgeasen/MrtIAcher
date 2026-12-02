import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';

it('renders the app title', () => {
  renderApp();
  expect(screen.getByRole('heading', { level: 1, name: 'MrtIAcher' })).toBeInTheDocument();
});

it('opens a writing attempt at /writing/attempt/:attemptId', async () => {
  window.location.hash = '#/writing/attempt/unknown';
  renderApp();
  expect(await screen.findByText('This attempt was not found.')).toBeInTheDocument();
});
