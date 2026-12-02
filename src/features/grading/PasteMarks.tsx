import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CriterionId } from '../../domain/grading';
import { parseMarksBlocks, type MarksError, type ParsedTask } from '../../prompts/marksBlock';
import { formatMark } from '../../ui/formatMark';
import type { GradingSource } from './gradingHelpers';
import { ManualMarks, type BandMarks } from './ManualMarks';

export interface GradingTaskInfo {
  taskId: string;
  title: string;
  criteria: readonly CriterionId[];
  /**
   * Read when the block has them, never required (speaking: Claude's phonological-control
   * estimate). They are shown as an estimate and handed over apart, in `GradingEntry.suggested`.
   */
  optionalCriteria?: readonly CriterionId[];
}

export interface GradingEntry {
  taskId: string;
  /** Bands of the task's `criteria` only. */
  marks: BandMarks;
  source: GradingSource;
  /** Bands read for the task's `optionalCriteria`; absent when there were none. */
  suggested?: BandMarks;
}

/** Splits what was read into the bands of `criteria` and those of `optionalCriteria`. */
function splitBands(
  task: GradingTaskInfo,
  read: BandMarks,
): { marks: BandMarks; suggested?: BandMarks } {
  const marks: BandMarks = {};
  for (const c of task.criteria) if (read[c] !== undefined) marks[c] = read[c];
  const suggested: BandMarks = {};
  for (const c of task.optionalCriteria ?? []) {
    if (!task.criteria.includes(c) && read[c] !== undefined) suggested[c] = read[c];
  }
  return Object.keys(suggested).length > 0 ? { marks, suggested } : { marks };
}

/** Saves the entries with the pasted answer as feedback; resolves false when nothing was stored. */
export type SaveGrading = (
  entries: GradingEntry[],
  feedback: string | undefined,
) => Promise<boolean>;

interface Reading {
  tasks: ParsedTask[];
  foreignTaskIds: string[];
}

/**
 * "Paste Claude's answer": reads the marks blocks and previews them per task. Nothing is stored until
 * "Save marks". A task that was not read cleanly shows why and opens its manual entry with what was
 * read already filled in.
 */
export function PasteMarks({ tasks, onSave }: { tasks: GradingTaskInfo[]; onSave: SaveGrading }) {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState('');
  const [reading, setReading] = useState<Reading | undefined>();
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  function read() {
    setReading(
      parseMarksBlocks(
        text,
        tasks.map((task) => ({
          taskId: task.taskId,
          criteria: task.criteria,
          ...(task.optionalCriteria ? { optionalCriteria: task.optionalCriteria } : {}),
        })),
      ),
    );
    setSaved(new Set());
    setSaveFailed(false);
  }

  async function save(entries: GradingEntry[]): Promise<boolean> {
    const ok = await onSave(entries, text);
    if (ok) setSaved((s) => new Set([...s, ...entries.map((e) => e.taskId)]));
    return ok;
  }

  async function saveParsed(entries: GradingEntry[]) {
    setSaving(true);
    setSaveFailed(false);
    const ok = await save(entries);
    setSaving(false);
    setSaveFailed(!ok);
  }

  const parsedEntries: GradingEntry[] = (reading?.tasks ?? []).flatMap((p, i) => {
    const task = tasks[i];
    return p.ok && task
      ? [{ taskId: p.taskId, ...splitBands(task, p.marks), source: 'parsed' }]
      : [];
  });
  const parsedSaved = parsedEntries.length > 0 && parsedEntries.every((e) => saved.has(e.taskId));

  return (
    <div className="space-y-3">
      <label className="block space-y-1">
        <span className="font-medium">{t('writing.grading.answer')}</span>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setReading(undefined);
          }}
          rows={8}
          className="block w-full rounded border border-slate-300 p-2 text-sm"
        />
      </label>
      <button
        type="button"
        disabled={text.trim() === ''}
        className="rounded border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60"
        onClick={read}
      >
        {t('writing.grading.read')}
      </button>

      {reading && (
        <div className="space-y-3">
          {reading.foreignTaskIds.length > 0 && (
            <p role="status" className="text-sm text-amber-800">
              {t('writing.grading.foreign', { ids: reading.foreignTaskIds.join(', ') })}
            </p>
          )}
          {reading.tasks.map((parsed, i) => {
            const task = tasks[i];
            if (!task) return null;
            const headingId = `${id}-task-${i}`;
            return (
              <section
                key={task.taskId}
                aria-labelledby={headingId}
                className="space-y-2 rounded border border-slate-200 p-3"
              >
                <h3 id={headingId} className="font-semibold">
                  {task.title}
                </h3>
                {parsed.ok ? (
                  <>
                    <BandList criteria={task.criteria} marks={parsed.marks} />
                    <SuggestedList task={task} marks={parsed.marks} />
                  </>
                ) : (
                  <>
                    <p className="text-sm text-amber-800">{t('writing.grading.notReadCleanly')}</p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-red-700">
                      {parsed.errors.map((error) => (
                        <li key={errorKey(error)}>
                          <ErrorText error={error} />
                        </li>
                      ))}
                    </ul>
                    {saved.has(task.taskId) ? (
                      <p role="status" className="text-sm text-green-800">
                        {t('writing.grading.saved')}
                      </p>
                    ) : (
                      <ManualMarks
                        title={task.title}
                        criteria={task.criteria}
                        initial={parsed.partial}
                        onSave={(marks) => {
                          // An estimate read before the error is kept as a suggestion.
                          const { suggested } = splitBands(task, parsed.partial);
                          return save([
                            {
                              taskId: task.taskId,
                              marks,
                              source: 'manual',
                              ...(suggested ? { suggested } : {}),
                            },
                          ]);
                        }}
                      />
                    )}
                  </>
                )}
              </section>
            );
          })}
          {parsedEntries.length > 0 &&
            (parsedSaved ? (
              <p role="status" className="text-sm text-green-800">
                {t('writing.grading.saved')}
              </p>
            ) : (
              <button
                type="button"
                disabled={saving}
                className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60"
                onClick={() => void saveParsed(parsedEntries)}
              >
                {saving ? t('writing.grading.saving') : t('writing.grading.save')}
              </button>
            ))}
          {saveFailed && (
            <p role="alert" className="text-sm text-red-700">
              {t('writing.grading.saveError')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** The bands read for optional criteria, labelled as Claude's estimate. */
function SuggestedList({ task, marks }: { task: GradingTaskInfo; marks: BandMarks }) {
  const { t, i18n } = useTranslation();
  const { suggested } = splitBands(task, marks);
  if (!suggested) return null;
  return (
    <ul className="space-y-1 text-sm text-slate-700">
      {Object.entries(suggested).map(([criterion, band]) => (
        <li key={criterion}>
          {t('writing.grading.suggested', {
            criterion: t(`criteria.${criterion}`),
            band: formatMark(i18n.language, band),
          })}
        </li>
      ))}
    </ul>
  );
}

function errorKey(error: MarksError): string {
  return error.code === 'missing-block' ? error.code : `${error.code}-${error.criterion}`;
}

function ErrorText({ error }: { error: MarksError }) {
  const { t } = useTranslation();
  if (error.code === 'missing-block') return <>{t('writing.grading.errors.missing-block')}</>;
  const criterion = t(`criteria.${error.criterion}`);
  if (error.code === 'missing-criterion') {
    return <>{t('writing.grading.errors.missing-criterion', { criterion })}</>;
  }
  return <>{t('writing.grading.errors.invalid-band', { criterion, value: error.value })}</>;
}

/** "Task fulfilment: 7" for every criterion that has a band. */
export function BandList({
  criteria,
  marks,
}: {
  criteria: readonly CriterionId[];
  marks: BandMarks;
}) {
  const { t, i18n } = useTranslation();
  return (
    <ul className="space-y-1 text-sm">
      {criteria.map((criterion) => {
        const band = marks[criterion];
        if (band === undefined) return null;
        return (
          <li key={criterion}>
            {t('writing.grading.band', {
              criterion: t(`criteria.${criterion}`),
              band: formatMark(i18n.language, band),
            })}
          </li>
        );
      })}
    </ul>
  );
}
