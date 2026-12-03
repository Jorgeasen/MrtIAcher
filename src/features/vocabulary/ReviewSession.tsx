import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Rating } from '../../domain/vocab/types';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { LINK_CLASS } from '../../ui/linkClass';
import { SkillFrame } from '../../ui/SkillFrame';
import { ProduceCard } from './ProduceCard';
import { RecogniseCard } from './RecogniseCard';
import { useVocabSession } from './useVocabSession';
import { RATING_KEYS } from './vocabData';

const RATINGS: readonly Rating[] = [1, 2, 3, 4];

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link to="/vocabulary" className={`inline-block ${LINK_CLASS}`}>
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
        <p role="alert" className="font-semibold text-danger">
          {t('vocabulary.loadError')}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" onClick={retry}>
            {t('common.retry')}
          </Button>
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
      <Card as="section" elevated aria-labelledby="session-done" className="space-y-3">
        <h2 id="session-done" className="text-lg leading-snug font-extrabold">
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
      </Card>
    );
  } else {
    const onRate = (rating: Rating) => void rate(rating);
    const key = `${index}:${current.card.id}`;
    body = (
      <div className="space-y-4">
        <p className="flex justify-between gap-2 text-sm font-semibold text-cobalt">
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
          <p role="alert" className="text-sm font-semibold text-danger">
            {t('vocabulary.answerSaveError')}
          </p>
        )}
      </div>
    );
  }

  return (
    <SkillFrame title={t('vocabulary.reviewTitle')} skill="vocabulary" crumb={t('nav.vocabulary')}>
      {body}
    </SkillFrame>
  );
}
