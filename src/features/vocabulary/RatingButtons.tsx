import { useTranslation } from 'react-i18next';
import type { Rating } from '../../domain/vocab/types';
import { RATING_KEYS } from './vocabData';

const RATING_STYLES: Record<Rating, string> = {
  1: 'border-danger/30 bg-danger-soft',
  2: 'border-warning/30 bg-warning-soft',
  3: 'border-success/30 bg-success-soft',
  4: 'border-cobalt/30 bg-cobalt/10',
};

/** One button per rating; `labels` overrides a button's i18n key (e.g. "It was a typo"). */
export function RatingButtons({
  ratings,
  disabled,
  onRate,
  labels = {},
}: {
  ratings: readonly Rating[];
  disabled: boolean;
  onRate: (rating: Rating) => void;
  labels?: Partial<Record<Rating, string>>;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {ratings.map((rating) => (
        <button
          key={rating}
          type="button"
          disabled={disabled}
          className={`min-h-11 rounded-xl border px-3 py-3 font-semibold text-ink not-disabled:hover:border-ink/50 disabled:cursor-not-allowed disabled:opacity-60 ${RATING_STYLES[rating]}`}
          onClick={() => onRate(rating)}
        >
          {t(labels[rating] ?? RATING_KEYS[rating])}
        </button>
      ))}
    </div>
  );
}
