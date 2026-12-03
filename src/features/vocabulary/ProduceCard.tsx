import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { checkTypedAnswer } from '../../domain/vocab/answer';
import type { Rating } from '../../domain/vocab/types';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { FIELD_BASE_CLASS } from '../../ui/fieldClass';
import { RatingButtons } from './RatingButtons';
import { fillGap, type VocabWord } from './vocabData';

const RIGHT: readonly Rating[] = [3, 4];
const WRONG: readonly Rating[] = [1, 2];
/** Nothing typed: there is no typo to forgive. */
const AGAIN_ONLY: readonly Rating[] = [1];

/**
 * English definition (or the Spanish translation when an own word has none) and the gapped
 * sentence; the learner types the word. Right → Good or Easy. Wrong → the right answer, then
 * Again, or "It was a typo" (Hard), so a typo never counts as forgetting the word.
 */
export function ProduceCard({
  word,
  disabled,
  focusHeading = false,
  onRate,
}: {
  word: VocabWord;
  disabled: boolean;
  /** Focus the heading on mount: set for every card after the first. */
  focusHeading?: boolean;
  onRate: (rating: Rating) => void;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | undefined>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const answer = word.answers[0] ?? word.word;
  const hint = word.definition ?? word.translation;

  useEffect(() => {
    if (focusHeading) headingRef.current?.focus();
  }, [focusHeading]);

  useEffect(() => {
    if (result !== undefined) resultRef.current?.focus();
  }, [result]);

  function check(event: FormEvent) {
    event.preventDefault();
    if (result) return;
    setResult(checkTypedAnswer(typed, word.answers) ? 'right' : 'wrong');
  }

  return (
    <Card elevated className="space-y-4 border-t-4 border-cobalt">
      <div className="space-y-2">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-semibold break-words"
          lang={word.definition ? 'en' : 'es'}
        >
          {hint}
        </h2>
        <p className="break-words">{word.example}</p>
      </div>
      <form className="space-y-2" onSubmit={check}>
        <label htmlFor={inputId} className="block text-sm font-semibold">
          {t('vocabulary.typeWord')}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            type="text"
            value={typed}
            readOnly={result !== undefined}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            lang="en"
            className={`min-w-0 flex-1 px-3 py-2 ${FIELD_BASE_CLASS}`}
          />
          {result === undefined && <Button type="submit">{t('vocabulary.check')}</Button>}
        </div>
      </form>
      {result !== undefined && (
        <div className="space-y-3">
          <div
            ref={resultRef}
            tabIndex={-1}
            role="status"
            aria-live="polite"
            className={`space-y-1 rounded-xl border p-3 ${
              result === 'right'
                ? 'border-success/30 bg-success-soft'
                : 'border-danger/30 bg-danger-soft'
            }`}
          >
            <p className={`font-extrabold ${result === 'right' ? 'text-success' : 'text-danger'}`}>
              {result === 'right' ? t('vocabulary.correct') : t('vocabulary.wrong', { answer })}
            </p>
            {word.example && <p className="break-words">{fillGap(word.example, answer)}</p>}
          </div>
          {result === 'right' ? (
            <RatingButtons ratings={RIGHT} disabled={disabled} onRate={onRate} />
          ) : (
            <RatingButtons
              ratings={typed.trim() === '' ? AGAIN_ONLY : WRONG}
              disabled={disabled}
              onRate={onRate}
              labels={{ 2: 'vocabulary.typo' }}
            />
          )}
        </div>
      )}
    </Card>
  );
}
