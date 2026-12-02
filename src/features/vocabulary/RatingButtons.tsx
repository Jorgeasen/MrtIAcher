import { useTranslation } from 'react-i18next';
import type { Rating } from '../../domain/vocab/types';
import { RATING_KEYS } from './vocabData';

const RATING_STYLES: Record<Rating, string> = {
  1: 'border-red-300 bg-red-50 text-red-900',
  2: 'border-amber-300 bg-amber-50 text-amber-900',
  3: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  4: 'border-sky-300 bg-sky-50 text-sky-900',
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
          className={`rounded border px-3 py-3 font-medium disabled:opacity-60 ${RATING_STYLES[rating]}`}
          onClick={() => onRate(rating)}
        >
          {t(labels[rating] ?? RATING_KEYS[rating])}
        </button>
      ))}
    </div>
  );
}
