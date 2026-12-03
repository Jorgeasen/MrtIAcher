import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BANDS, isBand, type Band, type CriterionId } from '../../domain/grading';
import { Button } from '../../ui/Button';
import { FIELD_BASE_CLASS, FIELD_CLASS } from '../../ui/fieldClass';
import { formatMark } from '../../ui/formatMark';

export type BandMarks = Partial<Record<CriterionId, Band>>;

/**
 * One band selector per criterion (the ten bands, nothing else). Saving needs every criterion.
 * `onSave` resolves false when the marks could not be stored: they stay on screen.
 */
export function ManualMarks({
  title,
  criteria,
  initial = {},
  initialFeedback = '',
  withFeedback = false,
  onSave,
}: {
  title: string;
  criteria: readonly CriterionId[];
  initial?: BandMarks;
  /** Starting comment, e.g. Claude's earlier feedback, so a manual correction keeps it. */
  initialFeedback?: string;
  withFeedback?: boolean;
  onSave: (marks: BandMarks, feedback: string | undefined) => Promise<boolean>;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [marks, setMarks] = useState<BandMarks>(() => ({ ...initial }));
  const [feedback, setFeedback] = useState(initialFeedback);
  const [problem, setProblem] = useState<'incomplete' | 'save' | undefined>();
  const [saving, setSaving] = useState(false);

  function choose(criterion: CriterionId, value: string) {
    const band = Number(value);
    setMarks((m) => {
      const next = { ...m };
      if (value !== '' && isBand(band)) next[criterion] = band;
      else delete next[criterion];
      return next;
    });
  }

  async function save() {
    if (criteria.some((c) => marks[c] === undefined)) {
      setProblem('incomplete');
      return;
    }
    setProblem(undefined);
    setSaving(true);
    const chosen: BandMarks = {};
    for (const c of criteria) chosen[c] = marks[c];
    const ok = await onSave(chosen, withFeedback ? feedback : undefined);
    setSaving(false);
    if (!ok) setProblem('save');
  }

  return (
    <fieldset className="min-w-0 rounded-xl border border-line bg-surface p-4">
      {/* Floated, the legend sits inside the card instead of on its border. */}
      <legend className="float-left w-full font-extrabold break-words">
        {t('writing.grading.manualFor', { title })}
      </legend>
      <div className="clear-both space-y-3 pt-3">
        {criteria.map((criterion) => (
          <div key={criterion} className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`${id}-${criterion}`} className="text-sm">
              {t(`criteria.${criterion}`)}
            </label>
            <select
              id={`${id}-${criterion}`}
              value={marks[criterion] === undefined ? '' : String(marks[criterion])}
              onChange={(e) => choose(criterion, e.target.value)}
              className={`${FIELD_CLASS} min-h-11`}
            >
              <option value="" disabled>
                {t('writing.grading.chooseBand')}
              </option>
              {BANDS.map((band) => (
                <option key={band} value={String(band)}>
                  {formatMark(i18n.language, band)}
                </option>
              ))}
            </select>
          </div>
        ))}
        {withFeedback && (
          <label className="block space-y-1">
            <span className="text-sm font-semibold">{t('writing.grading.comment')}</span>
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={3}
              className={`${FIELD_BASE_CLASS} block w-full p-2 text-sm`}
            />
          </label>
        )}
        {problem && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t(
              problem === 'incomplete' ? 'writing.grading.incomplete' : 'writing.grading.saveError',
            )}
          </p>
        )}
        <Button disabled={saving} onClick={() => void save()}>
          {saving ? t('writing.grading.saving') : t('writing.grading.save')}
        </Button>
      </div>
    </fieldset>
  );
}
