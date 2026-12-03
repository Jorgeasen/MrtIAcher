import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import type { Repositories } from '../../data/repositories';
import { SettingsProvider, useSettings } from './SettingsProvider';

function Changer() {
  const { settings, update } = useSettings();
  return (
    <div>
      <output aria-label="changer-level">{settings.targetLevel}</output>
      <button onClick={() => void update({ targetLevel: 'B2' })}>to B2</button>
    </div>
  );
}

function Reader() {
  const { settings } = useSettings();
  return <output aria-label="reader-level">{settings.targetLevel}</output>;
}

function setup(repos: Repositories) {
  render(
    <RepositoryProvider repos={repos}>
      <SettingsProvider>
        <Changer />
        <Reader />
      </SettingsProvider>
    </RepositoryProvider>,
  );
}

it('persists the level and reflects it in another consumer', async () => {
  const user = userEvent.setup();
  const repos = createMemoryRepositories();
  setup(repos);
  await user.click(screen.getByRole('button', { name: 'to B2' }));
  expect(screen.getByLabelText('reader-level')).toHaveTextContent('B2');
  expect((await repos.settings.get()).targetLevel).toBe('B2');
});

it('loads the stored settings on mount', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ targetLevel: 'B2' });
  setup(repos);
  expect(await screen.findByLabelText('reader-level')).toHaveTextContent('B2');
});

it('rolls back when persisting fails', async () => {
  const user = userEvent.setup();
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const repos = createMemoryRepositories();
  repos.settings.update = () => Promise.reject(new Error('quota'));
  setup(repos);
  await user.click(screen.getByRole('button', { name: 'to B2' }));
  await vi.waitFor(() => expect(error).toHaveBeenCalled());
  expect(screen.getByLabelText('reader-level')).toHaveTextContent('B1');
  expect(screen.getByLabelText('changer-level')).toHaveTextContent('B1');
  error.mockRestore();
});

function LoadedProbe() {
  const { loaded } = useSettings();
  return <output aria-label="loaded">{String(loaded)}</output>;
}

it('reports when the stored settings have been read', async () => {
  render(
    <RepositoryProvider repos={createMemoryRepositories()}>
      <SettingsProvider>
        <LoadedProbe />
      </SettingsProvider>
    </RepositoryProvider>,
  );
  expect(screen.getByLabelText('loaded')).toHaveTextContent('false');
  expect(await screen.findByText('true')).toBeInTheDocument();
});

function ErrorProbe() {
  const { loaded, error } = useSettings();
  return <output aria-label="state">{`${String(loaded)}/${String(error)}`}</output>;
}

it('reports a failed read: loaded with the defaults, and error set', async () => {
  const repos = createMemoryRepositories();
  repos.settings.get = () => Promise.reject(new Error('blocked'));
  render(
    <RepositoryProvider repos={repos}>
      <SettingsProvider>
        <ErrorProbe />
      </SettingsProvider>
    </RepositoryProvider>,
  );
  expect(await screen.findByText('true/true')).toBeInTheDocument();
});

function Reloader() {
  const { settings, reload } = useSettings();
  return (
    <div>
      <output aria-label="topics">{(settings.vocab.activeTopics.B1 ?? []).join(',')}</output>
      <button onClick={() => void reload()}>reload</button>
    </div>
  );
}

it('reload re-reads the stored settings (e.g. after an import)', async () => {
  const user = userEvent.setup();
  const repos = createMemoryRepositories();
  render(
    <RepositoryProvider repos={repos}>
      <SettingsProvider>
        <Reloader />
      </SettingsProvider>
    </RepositoryProvider>,
  );
  await screen.findByLabelText('topics');
  // Written behind the provider's back, as an import does.
  await repos.settings.update({ vocab: { activeTopics: { B1: ['food', 'work'] } } });
  expect(screen.getByLabelText('topics')).toHaveTextContent('');
  await user.click(screen.getByRole('button', { name: 'reload' }));
  expect(await screen.findByText('food,work')).toBeInTheDocument();
});
