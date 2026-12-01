import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';

it('renders the app title', () => {
  renderApp();
  expect(screen.getByRole('heading', { level: 1, name: 'MrtIAcher' })).toBeInTheDocument();
});
