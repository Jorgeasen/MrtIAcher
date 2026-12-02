import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getRubric } from '../../content/rubrics';
import { ANCHOR_KEYS } from '../../content/rubric';
import type { Recording } from '../../data/recordings';
import { useRepositories } from '../../data/RepositoryProvider';
import { BANDS, isBand, type Band } from '../../domain/grading';
import type { Level, OralTaskType } from '../../domain/types';
import { formatMark } from '../../ui/formatMark';
import { DeleteRecordingButton } from './DeleteRecordingButton';
import { RecordingPlayer } from './RecordingPlayer';
import { PHONOLOGICAL_CONTROL } from './speakingHelpers';

type Audio =
  | { state: 'none' }
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'error' }
  | { state: 'ready'; recording: Recording };

/**
 * Phonological control, chosen by the learner: their recording (or a note that there is none),
 * a short guide of the anchor bands and Claude's estimate, preselected. Nothing is stored until
 * "Save my assessment".
 */
export function SelfAssessment({
  title,
  level,
  type,
  recordingId,
  suggested,
  current,
  onSave,
}: {
  title: string;
  level: Level;
  type: OralTaskType;
  recordingId?: string;
  suggested?: Band;
  /** The band the learner already chose, if any. */
  current?: Band;
  onSave: (band: Band) => Promise<boolean>;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const { recordings } = useRepositories();
  const [audio, setAudio] = useState<Audio>(() =>
    recordingId === undefined ? { state: 'none' } : { state: 'loading' },
  );
  const [band, setBand] = useState<Band | undefined>(current ?? suggested);
  const [problem, setProblem] = useState<'incomplete' | 'save' | undefined>();
  const [saving, setSaving] = useState(false);
  const guide = getRubric(level)?.oral?.[type]?.[PHONOLOGICAL_CONTROL];

  useEffect(() => {
    if (recordingId === undefined) return;
    let active = true;
    recordings.get(recordingId).then(
      (recording) => {
        if (active) setAudio(recording ? { state: 'ready', recording } : { state: 'missing' });
      },
      (error: unknown) => {
        console.error('Could not load the recording', error);
        if (active) setAudio({ state: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [recordings, recordingId]);

  async function save() {
    if (band === undefined) {
      setProblem('incomplete');
      return;
    }
    setProblem(undefined);
    setSaving(true);
    const ok = await onSave(band);
    setSaving(false);
    if (!ok) setProblem('save');
  }

  const headingId = `${id}-heading`;
  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 space-y-3 rounded border border-slate-300 p-3"
    >
      <h2 id={headingId} className="text-lg font-semibold break-words">
        {t('speaking.self.title', { title })}
      </h2>
      <p className="text-sm text-slate-600">{t('speaking.self.intro')}</p>

      {audio.state === 'ready' && (
        <>
          <RecordingPlayer recording={audio.recording} />
          <DeleteRecordingButton
            recordingId={audio.recording.id}
            onDeleted={() => setAudio({ state: 'missing' })}
          />
        </>
      )}
      {audio.state === 'loading' && <p className="text-sm">{t('practice.loading')}</p>}
      {audio.state === 'none' && (
        <p className="text-sm text-slate-700">{t('speaking.self.noRecording')}</p>
      )}
      {audio.state === 'missing' && (
        <p className="text-sm text-amber-800">{t('speaking.self.missing')}</p>
      )}
      {audio.state === 'error' && (
        <p className="text-sm text-amber-800">{t('speaking.self.loadError')}</p>
      )}

      {guide ? (
        <details className="rounded border border-slate-200 p-2" open>
          <summary className="cursor-pointer font-medium">{t('speaking.self.guide')}</summary>
          <dl className="mt-2 space-y-1 text-sm">
            {ANCHOR_KEYS.map((key) => (
              <div key={key} className="flex gap-2">
                <dt className="w-8 shrink-0 font-semibold tabular-nums">
                  {formatMark(i18n.language, Number(key))}
                </dt>
                <dd className="min-w-0 break-words">{guide.anchors[key]}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : (
        <p className="text-sm text-slate-600">{t('speaking.self.noGuide')}</p>
      )}

      {suggested !== undefined && (
        <p className="text-sm">
          {t('speaking.self.estimate', { band: formatMark(i18n.language, suggested) })}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-band`} className="text-sm font-medium">
          {t('speaking.self.band')}
        </label>
        <select
          id={`${id}-band`}
          value={band === undefined ? '' : String(band)}
          onChange={(e) => {
            const value = Number(e.target.value);
            setBand(e.target.value !== '' && isBand(value) ? value : undefined);
          }}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        >
          <option value="" disabled>
            {t('writing.grading.chooseBand')}
          </option>
          {BANDS.map((b) => (
            <option key={b} value={String(b)}>
              {formatMark(i18n.language, b)}
            </option>
          ))}
        </select>
      </div>
      {problem && (
        <p role="alert" className="text-sm text-red-700">
          {t(problem === 'incomplete' ? 'speaking.self.incomplete' : 'speaking.self.saveError')}
        </p>
      )}
      <button
        type="button"
        disabled={saving}
        className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-60"
        onClick={() => void save()}
      >
        {saving ? t('speaking.self.saving') : t('speaking.self.save')}
      </button>
    </section>
  );
}
