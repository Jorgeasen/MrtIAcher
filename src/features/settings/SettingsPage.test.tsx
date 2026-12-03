import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { SettingsProvider, useSettings } from '../../app/settings/SettingsProvider';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import { SettingsPage } from './SettingsPage';

function setup() {
  const repos = createMemoryRepositories();
  render(
    <MemoryRouter>
      <RepositoryProvider repos={repos}>
        <SettingsProvider>
          <SettingsPage />
        </SettingsProvider>
      </RepositoryProvider>
    </MemoryRouter>,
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

it('shows the credits for the voices and the vocabulary data, with links', () => {
  setup();
  expect(screen.getByRole('heading', { level: 2, name: 'Credits' })).toBeInTheDocument();
  expect(screen.getByText(/VCTK and LibriTTS-R models \(CC BY 4\.0\)/)).toBeInTheDocument();
  expect(screen.getByText(/CEFR-J Vocabulary Profile \(Tono Lab, TUFS\)/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'LibriTTS-R' })).toHaveAttribute(
    'href',
    'https://www.openslr.org/141/',
  );
  const credits = screen.getByRole('region', { name: 'Credits' });
  expect(within(credits).getAllByRole('link')).toHaveLength(4);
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

it('shows the new value immediately, before the write resolves', async () => {
  const user = userEvent.setup();
  const repos = createMemoryRepositories();
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const update = repos.settings.update.bind(repos.settings);
  repos.settings.update = async (patch) => {
    await gate;
    return update(patch);
  };
  render(
    <MemoryRouter>
      <RepositoryProvider repos={repos}>
        <SettingsProvider>
          <SettingsPage />
        </SettingsProvider>
      </RepositoryProvider>
    </MemoryRouter>,
  );
  await user.selectOptions(screen.getByLabelText('Target level'), 'B2');
  expect(screen.getByLabelText('Target level')).toHaveValue('B2');
  release();
  await vi.waitFor(async () => expect((await repos.settings.get()).targetLevel).toBe('B2'));
});

it('rolls back the select and keeps the UI language when the write fails', async () => {
  const user = userEvent.setup();
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const repos = createMemoryRepositories();
  repos.settings.update = () => Promise.reject(new Error('quota'));
  render(
    <MemoryRouter>
      <RepositoryProvider repos={repos}>
        <SettingsProvider>
          <SettingsPage />
        </SettingsProvider>
      </RepositoryProvider>
    </MemoryRouter>,
  );
  await user.selectOptions(screen.getByLabelText('Language'), 'Español');
  await vi.waitFor(() => expect(error).toHaveBeenCalled());
  expect(screen.getByLabelText('Language')).toHaveValue('auto');
  expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  error.mockRestore();
});

it('offers transcription off by default, with its notice, and persists it', async () => {
  const user = userEvent.setup();
  const repos = setup();
  const box = screen.getByRole('checkbox', { name: 'Transcribe my speaking practice' });
  expect(box).not.toBeChecked();
  expect(screen.getByText(/sent to Google's or Apple's servers/)).toBeInTheDocument();
  await user.click(box);
  expect(box).toBeChecked();
  expect((await repos.settings.get()).transcription).toBe(true);
});

it('shows the transcription setting in Spanish', async () => {
  const user = userEvent.setup();
  setup();
  await user.selectOptions(screen.getByLabelText('Language'), 'Español');
  expect(
    await screen.findByRole('checkbox', { name: 'Transcribir mi práctica oral' }),
  ).not.toBeChecked();
  expect(screen.getByText(/servidores de Google o de Apple/)).toBeInTheDocument();
});

it('persists the number of new words per day', async () => {
  const user = userEvent.setup();
  const repos = setup();
  const select = screen.getByLabelText('New words per day');
  expect(select).toHaveValue('10');
  await user.selectOptions(select, '20');
  expect((await repos.settings.get()).vocab.newPerDay).toBe(20);
});

it('includes the Backup section', () => {
  setup();
  expect(screen.getByRole('heading', { level: 2, name: 'Backup' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Export my progress' })).toBeInTheDocument();
});

it('saves and clears the display name and the exam date, and says they are private', async () => {
  const user = userEvent.setup();
  const repos = setup();
  expect(screen.getByText('Both are optional and never leave this device.')).toBeInTheDocument();
  await user.type(screen.getByLabelText('Your name'), '  Jorge ');
  await user.tab();
  expect((await repos.settings.get()).displayName).toBe('Jorge');
  const date = screen.getByLabelText('Exam date');
  expect(date).toHaveAttribute('type', 'date');
  await user.type(date, '2027-02-10');
  await vi.waitFor(async () => expect((await repos.settings.get()).examDate).toBe('2027-02-10'));
  await user.clear(screen.getByLabelText('Your name'));
  await user.tab();
  await vi.waitFor(async () => expect((await repos.settings.get()).displayName).toBeUndefined());
  await user.clear(date);
  await vi.waitFor(async () => expect((await repos.settings.get()).examDate).toBeUndefined());
});

it('shows the personal fields in Spanish', async () => {
  const user = userEvent.setup();
  setup();
  await user.selectOptions(screen.getByLabelText('Language'), 'Español');
  expect(await screen.findByLabelText('Tu nombre')).toBeInTheDocument();
  expect(screen.getByLabelText('Fecha del examen')).toBeInTheDocument();
  expect(
    screen.getByText('Los dos son opcionales y no salen de este dispositivo.'),
  ).toBeInTheDocument();
});

it('saves the name typed without leaving the field when the page goes away', async () => {
  const user = userEvent.setup();
  const repos = createMemoryRepositories();
  const view = render(
    <MemoryRouter>
      <RepositoryProvider repos={repos}>
        <SettingsProvider>
          <SettingsPage />
        </SettingsProvider>
      </RepositoryProvider>
    </MemoryRouter>,
  );
  await user.type(screen.getByLabelText('Your name'), 'Ana María');
  expect(screen.getByLabelText('Your name')).toHaveValue('Ana María');
  view.unmount();
  await vi.waitFor(async () => expect((await repos.settings.get()).displayName).toBe('Ana María'));
});

it('shows a name changed from outside (like a backup import) in the field', async () => {
  const repos = createMemoryRepositories();
  const Reloader = () => {
    const { reload } = useSettings();
    return <button onClick={() => void reload()}>reload</button>;
  };
  render(
    <MemoryRouter>
      <RepositoryProvider repos={repos}>
        <SettingsProvider>
          <SettingsPage />
          <Reloader />
        </SettingsProvider>
      </RepositoryProvider>
    </MemoryRouter>,
  );
  await repos.settings.update({ displayName: 'Imported' });
  await userEvent.setup().click(screen.getByRole('button', { name: 'reload' }));
  await vi.waitFor(() => expect(screen.getByLabelText('Your name')).toHaveValue('Imported'));
});

it('keeps a saved exam date while an incomplete date is being typed, then saves the final one', async () => {
  const repos = createMemoryRepositories();
  await repos.settings.update({ examDate: '2026-12-15' });
  render(
    <MemoryRouter>
      <RepositoryProvider repos={repos}>
        <SettingsProvider>
          <SettingsPage />
        </SettingsProvider>
      </RepositoryProvider>
    </MemoryRouter>,
  );
  const date = screen.getByLabelText('Exam date');
  await vi.waitFor(() => expect(date).toHaveValue('2026-12-15'));
  // Chrome reports the year as it is typed: 0002, 0020, 0202, 2027.
  for (const year of ['0002', '0020', '0202']) {
    fireEvent.change(date, { target: { value: `${year}-12-15` } });
    expect(date).toHaveValue(`${year}-12-15`);
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect((await repos.settings.get()).examDate).toBe('2026-12-15');
  expect(date).toHaveValue('0202-12-15');
  fireEvent.change(date, { target: { value: '2027-12-15' } });
  await vi.waitFor(async () => expect((await repos.settings.get()).examDate).toBe('2027-12-15'));
  expect(date).toHaveValue('2027-12-15');
});

it('shows an exam date changed from outside (like a backup import) in the field', async () => {
  const repos = createMemoryRepositories();
  const Reloader = () => {
    const { reload } = useSettings();
    return <button onClick={() => void reload()}>reload</button>;
  };
  render(
    <MemoryRouter>
      <RepositoryProvider repos={repos}>
        <SettingsProvider>
          <SettingsPage />
          <Reloader />
        </SettingsProvider>
      </RepositoryProvider>
    </MemoryRouter>,
  );
  await repos.settings.update({ examDate: '2027-03-01' });
  await userEvent.setup().click(screen.getByRole('button', { name: 'reload' }));
  await vi.waitFor(() => expect(screen.getByLabelText('Exam date')).toHaveValue('2027-03-01'));
});
