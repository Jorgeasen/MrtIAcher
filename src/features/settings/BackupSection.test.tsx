import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SettingsProvider, useSettings } from '../../app/settings/SettingsProvider';
import { makeAttempt } from '../../data/attemptRepository.contract';
import { createBackupFile, parseBackup, type BackupData } from '../../data/backup/format';
import { createMemoryRepositories } from '../../data/memory/createMemoryRepositories';
import { RepositoryProvider } from '../../data/RepositoryProvider';
import type { Repositories } from '../../data/repositories';
import { initI18n } from '../../i18n';
import { makeMockExam } from '../../data/mockExamRepository.contract';
import { makeOwnWord } from '../../data/vocabRepository.contract';
import { BackupSection } from './BackupSection';

let blobs: Blob[] = [];
let clicked: { download: string; href: string }[] = [];

beforeEach(() => {
  blobs = [];
  clicked = [];
  Object.assign(URL, {
    createObjectURL: vi.fn((blob: Blob) => {
      blobs.push(blob);
      return `blob:backup-${blobs.length}`;
    }),
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push({ download: this.download, href: this.href });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function Topics() {
  const { settings } = useSettings();
  return (
    <output aria-label="active topics">{(settings.vocab.activeTopics.B1 ?? []).join(',')}</output>
  );
}

function setup(repos: Repositories = createMemoryRepositories()) {
  render(
    <RepositoryProvider repos={repos}>
      <SettingsProvider>
        <BackupSection />
        <Topics />
      </SettingsProvider>
    </RepositoryProvider>,
  );
  return repos;
}

function backupText(data: BackupData): string {
  return JSON.stringify(createBackupFile(data, 1000));
}

async function otherDevice(): Promise<BackupData> {
  const phone = createMemoryRepositories();
  await phone.attempts.save(makeAttempt({ id: 'phone-1' }));
  await phone.vocab.saveOwnWord(makeOwnWord({ id: 'own-phone' }));
  await phone.settings.update({ vocab: { activeTopics: { B1: ['work'] } } });
  return phone.backup.exportData();
}

async function upload(text: string, name = 'backup.json') {
  const user = userEvent.setup();
  await user.upload(
    screen.getByLabelText('Import'),
    new File([text], name, { type: 'application/json' }),
  );
  return user;
}

it('shows the Backup section with its two actions', () => {
  setup();
  const section = screen.getByRole('region', { name: 'Backup' });
  expect(within(section).getByRole('button', { name: 'Export my progress' })).toBeInTheDocument();
  expect(within(section).getByLabelText('Import')).toHaveAttribute('type', 'file');
});

it('"Export my progress" downloads mrtiacher-backup-<local date>.json with all the progress', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 3, 23, 30));
  const user = userEvent.setup();
  const repos = createMemoryRepositories();
  await repos.attempts.save(makeAttempt({ id: 'pc-1' }));
  setup(repos);
  await user.click(screen.getByRole('button', { name: 'Export my progress' }));
  await vi.waitFor(() => expect(clicked).toHaveLength(1));
  expect(clicked[0]?.download).toBe('mrtiacher-backup-2026-12-03.json');
  expect(clicked[0]?.href).toBe('blob:backup-1');
  const parsed = parseBackup(await blobs[0]!.text());
  expect(parsed.ok && parsed.file.data.attempts.map((a) => a.id)).toEqual(['pc-1']);
  expect(parsed.ok && parsed.file.exportedAt).toBe(new Date(2026, 11, 3, 23, 30).getTime());
});

it('"Import" shows the summary per type and the deleted-words note, and applies only after confirming', async () => {
  const repos = setup();
  const data = await otherDevice();
  const user = await upload(backupText(data));
  const table = await screen.findByRole('table');
  const row = (name: string) => within(table).getByRole('row', { name: new RegExp(`^${name}`) });
  expect(
    within(row('Attempts'))
      .getAllByRole('cell')
      .map((c) => c.textContent),
  ).toEqual(['1', '0']);
  expect(
    within(row('Own words'))
      .getAllByRole('cell')
      .map((c) => c.textContent),
  ).toEqual(['1', '0']);
  expect(
    within(row('Settings'))
      .getAllByRole('cell')
      .map((c) => c.textContent),
  ).toEqual(['0', '1']);
  expect(
    screen.getByText(
      'Own words you deleted on this device will come back if the file still has them.',
    ),
  ).toBeInTheDocument();
  // Nothing written yet.
  expect(await repos.attempts.get('phone-1')).toBeUndefined();
  await user.click(screen.getByRole('button', { name: 'Import these changes' }));
  expect(await screen.findByText('Progress imported.')).toBeInTheDocument();
  expect(await repos.attempts.get('phone-1')).toBeDefined();
  expect((await repos.vocab.listOwnWords()).map((w) => w.id)).toEqual(['own-phone']);
  // The settings in use reflect the import (topics joined) without reloading the page.
  expect(screen.getByLabelText('active topics')).toHaveTextContent('work');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('warns when the import abandons the mock exam in progress on this device', async () => {
  const repos = createMemoryRepositories();
  await repos.mockExams.save(makeMockExam({ id: 'pc', startedAt: 1000 }));
  setup(repos);
  const phone = createMemoryRepositories();
  await phone.mockExams.save(makeMockExam({ id: 'phone', startedAt: 5000 }));
  await upload(backupText(await phone.backup.exportData()));
  await screen.findByRole('table');
  expect(
    screen.getByText('Your mock exam in progress on this device will be abandoned.'),
  ).toBeInTheDocument();
});

it('does not warn when no local mock exam is abandoned', async () => {
  setup();
  await upload(backupText(await otherDevice()));
  await screen.findByRole('table');
  expect(screen.queryByText(/will be abandoned/)).not.toBeInTheDocument();
});

it('"Cancel" leaves everything as it was', async () => {
  const repos = setup();
  const user = await upload(backupText(await otherDevice()));
  await screen.findByRole('table');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(await repos.attempts.get('phone-1')).toBeUndefined();
});

it('a file with nothing new says so and offers nothing to apply', async () => {
  const repos = createMemoryRepositories();
  await repos.attempts.save(makeAttempt({ id: 'pc-1' }));
  setup(repos);
  const user = await upload(backupText(await repos.backup.exportData()));
  expect(await screen.findByText('This file has nothing new for this device.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Import these changes' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByText('This file has nothing new for this device.')).not.toBeInTheDocument();
});

it.each([
  ['{ broken', 'This file is not a valid backup: it is not JSON.'],
  [JSON.stringify({ app: 'other', format: 1 }), 'This file is not a MrtIAcher backup.'],
  [
    JSON.stringify({ app: 'mrtiacher', format: 2 }),
    'This backup comes from a newer version of MrtIAcher. Update the app and try again.',
  ],
  [
    JSON.stringify({ app: 'mrtiacher', format: 1, exportedAt: 1, data: { attempts: [{}] } }),
    'This backup is damaged. Nothing has been imported.',
  ],
])('explains a bad file clearly (%#)', async (text, message) => {
  const repos = setup();
  await upload(text);
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect((await repos.backup.exportData()).attempts).toEqual([]);
});

it('if applying fails, says that nothing changed', async () => {
  const repos = createMemoryRepositories();
  repos.backup.importData = () => Promise.reject(new Error('disk full'));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  setup(repos);
  const user = await upload(backupText(await otherDevice()));
  await user.click(await screen.findByRole('button', { name: 'Import these changes' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The import failed. Nothing has been changed.',
  );
});

it('is translated into Spanish', async () => {
  await initI18n('es');
  setup();
  const section = screen.getByRole('region', { name: 'Copia de seguridad' });
  expect(within(section).getByRole('button', { name: 'Exportar mi progreso' })).toBeInTheDocument();
  expect(within(section).getByLabelText('Importar')).toBeInTheDocument();
});
