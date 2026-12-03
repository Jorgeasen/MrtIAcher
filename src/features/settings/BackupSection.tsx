import { useId, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../app/settings/SettingsProvider';
import {
  BACKUP_TABLES,
  backupFileName,
  createBackupFile,
  parseBackup,
  type BackupData,
  type MergeSummary,
} from '../../data/backup/format';
import { useRepositories } from '../../data/RepositoryProvider';
import { mergeBackup } from '../../domain/backup/merge';
import { buttonClass } from '../../ui/buttonClass';

/** Far above any real backup (a year of daily practice is a few MB); guards against a wrong file. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;

const primary = buttonClass('primary');
const secondary = buttonClass('secondary');

type View =
  | { step: 'idle' }
  | { step: 'reading' }
  | { step: 'preview'; data: BackupData; summary: MergeSummary; applying: boolean }
  | { step: 'done' }
  | { step: 'error'; message: string };

/** Offers a text as a file download through a temporary object URL. */
function download(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Revoked later, not at once: some browsers read the URL after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function isEmpty(summary: MergeSummary): boolean {
  return BACKUP_TABLES.every((table) => summary.added[table] + summary.updated[table] === 0);
}

/** Settings → Backup: export all the progress to a file and import (merge) one. */
export function BackupSection() {
  const { t } = useTranslation();
  const { backup } = useRepositories();
  const { reload } = useSettings();
  const id = useId();
  const [view, setView] = useState<View>({ step: 'idle' });
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);

  async function exportProgress() {
    setExporting(true);
    setExportFailed(false);
    try {
      const file = createBackupFile(await backup.exportData(), Date.now());
      download(JSON.stringify(file), backupFileName(new Date(file.exportedAt)));
    } catch (error) {
      console.error('Could not export the progress', error);
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Reset so that choosing the same file again fires a new change.
    input.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setView({ step: 'error', message: t('backup.tooLarge') });
      return;
    }
    setView({ step: 'reading' });
    try {
      const parsed = parseBackup(await file.text());
      if (!parsed.ok) {
        setView({ step: 'error', message: t(`backup.errors.${parsed.error}`) });
        return;
      }
      const { summary } = mergeBackup(await backup.exportData(), parsed.file.data);
      setView({ step: 'preview', data: parsed.file.data, summary, applying: false });
    } catch (error) {
      console.error('Could not read the backup file', error);
      setView({ step: 'error', message: t('backup.readError') });
    }
  }

  async function confirm(data: BackupData, summary: MergeSummary) {
    setView({ step: 'preview', data, summary, applying: true });
    try {
      // Merges again with the data stored right now, inside the write transaction.
      await backup.importData(data);
    } catch (error) {
      console.error('Could not import the backup', error);
      setView({ step: 'error', message: t('backup.applyError') });
      return;
    }
    await reload();
    setView({ step: 'done' });
  }

  const headingId = `${id}-heading`;
  const busy = view.step === 'reading' || (view.step === 'preview' && view.applying);
  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-3">
      <h2 id={headingId} className="text-lg leading-snug font-extrabold">
        {t('backup.title')}
      </h2>
      <p className="text-sm text-ink/75">{t('backup.intro')}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          // While the import asks for confirmation, that is the screen's main action.
          className={view.step === 'preview' && !isEmpty(view.summary) ? secondary : primary}
          disabled={exporting}
          onClick={() => void exportProgress()}
        >
          {t('backup.export')}
        </button>
        <label
          className={`${secondary} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-cobalt ${busy ? 'pointer-events-none opacity-60' : ''}`}
        >
          {t('backup.import')}
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            disabled={busy}
            onChange={(e) => void chooseFile(e)}
          />
        </label>
      </div>
      {exportFailed && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {t('backup.exportError')}
        </p>
      )}
      {view.step === 'reading' && <p className="text-sm">{t('backup.reading')}</p>}
      {view.step === 'error' && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {view.message}
        </p>
      )}
      {view.step === 'done' && (
        <p role="status" className="text-sm font-semibold text-success">
          {t('backup.done')}
        </p>
      )}
      {view.step === 'preview' && isEmpty(view.summary) && (
        <div className="space-y-2 rounded-xl bg-canvas p-3">
          <p>{t('backup.nothing')}</p>
          <button type="button" className={secondary} onClick={() => setView({ step: 'idle' })}>
            {t('backup.close')}
          </button>
        </div>
      )}
      {view.step === 'preview' && !isEmpty(view.summary) && (
        <div className="space-y-3 rounded-xl bg-canvas p-3">
          <table className="w-full text-left text-sm">
            <caption className="mb-2 text-left font-extrabold">{t('backup.summaryTitle')}</caption>
            <thead>
              <tr>
                <th scope="col" className="py-1 pr-2">
                  {t('backup.colType')}
                </th>
                <th scope="col" className="px-2 py-1 text-right">
                  {t('backup.colAdded')}
                </th>
                <th scope="col" className="py-1 pl-2 text-right">
                  {t('backup.colUpdated')}
                </th>
              </tr>
            </thead>
            <tbody>
              {BACKUP_TABLES.map((table) => (
                <tr key={table} className="border-t border-line">
                  <th scope="row" className="py-1 pr-2 font-normal break-words">
                    {t(`backup.types.${table}`)}
                  </th>
                  <td className="px-2 py-1 text-right">{view.summary.added[table]}</td>
                  <td className="py-1 pl-2 text-right">{view.summary.updated[table]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm text-ink/75">{t('backup.keepsLocal')}</p>
          <p className="text-sm font-semibold text-warning">{t('backup.deletedNote')}</p>
          {view.summary.closedLocalMocks.length > 0 && (
            <p className="text-sm font-extrabold text-warning">{t('backup.closesLocalMock')}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primary}
              disabled={view.applying}
              onClick={() => void confirm(view.data, view.summary)}
            >
              {view.applying ? t('backup.applying') : t('backup.confirm')}
            </button>
            <button
              type="button"
              className={secondary}
              disabled={view.applying}
              onClick={() => setView({ step: 'idle' })}
            >
              {t('backup.cancel')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
