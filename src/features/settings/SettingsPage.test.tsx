import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { SettingsPage } from './SettingsPage';

function setup() {
  const repos = createMemoryRepositories();
  render(
    <RepositoryProvider repos={repos}>
      <SettingsPage />
    </RepositoryProvider>,
  );
  return repos;
}

it('switches the UI language and persists it', async () => {
  const user = userEvent.setup();
  const repos = setup();
  expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Language'), 'Español');
  expect(await screen.findByRole('heading', { level: 1, name: 'Ajustes' })).toBeInTheDocument();
  expect((await repos.settings.get()).uiLanguage).toBe('es');
});

it('persists the target level', async () => {
  const user = userEvent.setup();
  const repos = setup();
  await user.selectOptions(screen.getByLabelText('Target level'), 'B2');
  expect((await repos.settings.get()).targetLevel).toBe('B2');
});

it('stores null for automatic language', async () => {
  const user = userEvent.setup();
  const repos = setup();
  await user.selectOptions(screen.getByLabelText('Language'), 'English');
  await user.selectOptions(screen.getByLabelText('Language'), 'Automatic');
  expect((await repos.settings.get()).uiLanguage).toBeNull();
});
