import { useTranslation } from 'react-i18next';
import { getExamSpec } from '../../content/examSpecs';
import { mediationActivityMark } from '../../domain/speakingScore';
import type { Level } from '../../domain/types';
import { Card } from '../../ui/Card';
import { formatMark } from '../../ui/formatMark';
import { MarkBar } from '../../ui/MarkBar';

/** Each mediation part (oral, written) is marked out of 20. */
export const MEDIATION_PART_MAX = 20;

/**
 * The orientative mediation mark: oral /20 + written /20 over 40, on the 0-10 scale; "Pending"
 * while either part is missing. `showOral` lists the oral part too (the hub; the speaking results
 * already show it with the task).
 */
export function MediationMark({
  level,
  oral,
  written,
  showOral = false,
}: {
  level: Level;
  oral: number | undefined;
  written: number | undefined;
  showOral?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const number = (n: number) => formatMark(i18n.language, n);
  const passRule = getExamSpec(level).passRule;
  const mark = mediationActivityMark(oral, written, passRule);
  return (
    <Card elevated className="space-y-2">
      {showOral && (
        <p>
          {oral === undefined
            ? t('mediation.noOral')
            : t('mediation.latestOral', { points: number(oral), max: MEDIATION_PART_MAX })}
        </p>
      )}
      <p>
        {written === undefined
          ? t('mediation.noWritten')
          : t('mediation.latestWritten', { points: number(written), max: MEDIATION_PART_MAX })}
      </p>
      <p className="text-lg font-extrabold">
        {mark === 'pending' ? t('mediation.pending') : t('mediation.mark', { mark: number(mark) })}
      </p>
      <MarkBar mark={mark} min={passRule.minPerActivity} />
      <p className="text-sm text-ink/75">{t('mediation.note')}</p>
    </Card>
  );
}
