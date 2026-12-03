import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Rating } from '../../domain/vocab/types';
import { ProduceCard } from './ProduceCard';
import { RecogniseCard } from './RecogniseCard';
import { useVocabSession } from './useVocabSession';
import { RATING_KEYS } from './vocabData';

const RATINGS: readonly Rating[] = [1, 2, 3, 4];

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link to="/vocabulary" className="inline-block text-indigo-700 underline">
      {t('vocabulary.back')}
    </Link>
  );
}

/** Today's session: one card at a time, `n / total`, and a summary at the end. */
export function ReviewSession() {
  const { t } = useTranslation();
  const session = useVocabSession();
  const {
    status,
    items,
    index,
    current,
    done,
    ratings,
    reviewedCards,
    saving,
    saveError,
    rate,
    retry,
  } = session;

  let body;
  if (status === 'loading') {
    body = <p>{t('vocabulary.loading')}</p>;
  } else if (status === 'error') {
    body = (
      <div className="space-y-3">
        <p role="alert" className="text-red-700">
          {t('vocabulary.loadError')}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={retry}
            className="rounded bg-indigo-600 px-3 py-2 text-sm text-white"
          >
            {t('common.retry')}
          </button>
          <BackLink />
        </div>
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <div className="space-y-3">
        <p>{t('vocabulary.nothingToReview')}</p>
        <BackLink />
      </div>
    );
  } else if (done || !current) {
    body = (
      <section aria-labelledby="session-done" className="space-y-3">
        <h2 id="session-done" className="text-xl font-semibold">
          {t('vocabulary.doneTitle')}
        </h2>
        <p>{t('vocabulary.doneCount', { count: reviewedCards })}</p>
        <p>{t('vocabulary.doneAnswers', { count: ratings.length })}</p>
        <ul className="space-y-1">
          {RATINGS.map((rating) => (
            <li key={rating}>
              {t('vocabulary.ratingCount', {
                rating: t(RATING_KEYS[rating]),
                count: ratings.filter((r) => r === rating).length,
              })}
            </li>
          ))}
        </ul>
        <BackLink />
      </section>
    );
  } else {
    const onRate = (rating: Rating) => void rate(rating);
    const key = `${index}:${current.card.id}`;
    body = (
      <div className="space-y-4">
        <p className="flex justify-between text-sm text-slate-600">
          <span>
            {current.card.kind === 'recognise'
              ? t('vocabulary.kindRecognise')
              : t('vocabulary.kindProduce')}
          </span>
          <span>{t('vocabulary.progress', { n: index + 1, total: items.length })}</span>
        </p>
        {current.card.kind === 'recognise' ? (
          <RecogniseCard
            key={key}
            word={current.word}
            disabled={saving}
            focusHeading={index > 0}
            onRate={onRate}
          />
        ) : (
          <ProduceCard
            key={key}
            word={current.word}
            disabled={saving}
            focusHeading={index > 0}
            onRate={onRate}
          />
        )}
        {saveError && (
          <p role="alert" className="text-sm text-red-700">
            {t('vocabulary.answerSaveError')}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('vocabulary.reviewTitle')}</h1>
      {body}
    </div>
  );
}
