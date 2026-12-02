import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Rating } from '../../domain/vocab/types';
import { RatingButtons } from './RatingButtons';
import { fillGap, type VocabWord } from './vocabData';

const ALL_RATINGS: readonly Rating[] = [1, 2, 3, 4];

/** Word, category and example → "Show meaning" → definition and translation → self-rating. */
export function RecogniseCard({
  word,
  disabled,
  onRate,
}: {
  word: VocabWord;
  disabled: boolean;
  onRate: (rating: Rating) => void;
}) {
  const { t } = useTranslation();
  const [revealed, setRevealed] = useState(false);
  const answer = word.answers[0] ?? word.word;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold break-words">{word.word}</h2>
        {word.partOfSpeech && (
          <p className="text-sm text-slate-600 italic">
            {t(`vocabulary.pos.${word.partOfSpeech}`)}
          </p>
        )}
        {word.example && <p className="break-words">{fillGap(word.example, answer)}</p>}
      </div>
      {revealed ? (
        <div className="space-y-3">
          <div className="space-y-1 rounded border border-slate-200 bg-slate-50 p-3">
            {word.definition && <p className="break-words">{word.definition}</p>}
            <p className="font-medium break-words" lang="es">
              {word.translation}
            </p>
          </div>
          <RatingButtons ratings={ALL_RATINGS} disabled={disabled} onRate={onRate} />
        </div>
      ) : (
        <button
          type="button"
          className="w-full rounded bg-indigo-600 px-4 py-3 text-white"
          onClick={() => setRevealed(true)}
        >
          {t('vocabulary.showMeaning')}
        </button>
      )}
    </div>
  );
}
