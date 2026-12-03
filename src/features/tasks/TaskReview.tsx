import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaskContent } from '../../content/taskContent';
import type { Attempt } from '../../data/attempts';
import type { TaskScore } from '../../domain/taskScoring';
import { Card } from '../../ui/Card';
import { audioUrl } from '../listening/audioUrl';
import { PracticePlayer } from '../listening/PracticePlayer';
import { AddWordDialog } from '../vocabulary/AddWordDialog';
import { AddWordsToggle, PickableText, type PickedWord } from '../vocabulary/WordPicker';
import { readingText, segmentsOf } from './reviewText';

interface ReviewRow {
  id: string;
  prompt?: string;
  given: (answer: string) => string;
  correct: string;
  explanation: string;
}

function rows(task: TaskContent): ReviewRow[] {
  const optionLabel = (options: { id: string; text: string }[]) => (id: string) => {
    const found = options.find((o) => o.id === id);
    return found ? `${found.id} — ${found.text}` : id;
  };
  switch (task.type) {
    case 'matching': {
      const label = optionLabel(task.options);
      return task.items.map((i) => ({
        id: i.id,
        prompt: i.prompt,
        given: label,
        correct: label(i.answer),
        explanation: i.explanation,
      }));
    }
    case 'gapped-text': {
      const label = optionLabel(task.candidates);
      return task.items.map((i) => ({
        id: i.id,
        given: label,
        correct: label(i.answer),
        explanation: i.explanation,
      }));
    }
    case 'multiple-choice':
      return task.items.map((i) => {
        const label = optionLabel(i.options);
        return {
          id: i.id,
          prompt: i.prompt,
          given: label,
          correct: label(i.answer),
          explanation: i.explanation,
        };
      });
    case 'sentence-completion':
      return task.items.map((i) => ({
        id: i.id,
        prompt: i.prompt,
        given: (answer) => answer,
        correct: i.answers.join(' / '),
        explanation: i.explanation,
      }));
  }
}

// The status is also written out in the row: the coloured left edge is never the only signal.
const STATUS_EDGE = {
  correct: 'border-l-success',
  incorrect: 'border-l-danger',
  unanswered: 'border-l-ink/30',
} as const;

const STATUS_TEXT = {
  correct: 'text-success',
  incorrect: 'text-danger',
  unanswered: 'text-ink/75',
} as const;

export function TaskReview({
  task,
  score,
  attempt,
}: {
  task: TaskContent;
  score: TaskScore;
  attempt: Attempt;
}) {
  const { t } = useTranslation();
  const answers = attempt.tasks.find((a) => a.taskId === task.id)?.answers ?? {};
  const stimulus = task.stimulus;
  const text = readingText(task);
  // Reading matching without a stimulus: its items are the paragraphs of the text.
  const pickablePrompts = task.type === 'matching' && task.activity === 'reading' && !stimulus;
  const canPick = text !== undefined || stimulus?.kind === 'audio' || pickablePrompts;
  const [addWords, setAddWords] = useState(false);
  const [picked, setPicked] = useState<PickedWord | undefined>();

  function closeDialog() {
    const target = picked?.returnFocus;
    setPicked(undefined);
    target?.focus();
  }

  return (
    <div className="space-y-4">
      <Card as="section" elevated className="space-y-1">
        <p className="text-xl font-extrabold">
          {t('review.summary', { correct: score.correct, max: score.maxPoints })}
        </p>
        <p className="text-sm">{t('review.extra', { n: score.extraAnswers })}</p>
        <p className="text-sm">
          {t('review.points', { points: score.points, max: score.maxPoints })}
        </p>
      </Card>

      {canPick && (
        <AddWordsToggle
          on={addWords}
          onToggle={() => {
            setAddWords((on) => !on);
            setPicked(undefined);
          }}
        />
      )}

      {text && (
        <Card
          as="section"
          elevated
          aria-labelledby={`${task.id}-text`}
          className="min-w-0 space-y-3 leading-relaxed"
        >
          <h2 id={`${task.id}-text`} className="text-lg font-extrabold">
            {text.title ?? t('review.text')}
          </h2>
          {text.paragraphs.map((segments, i) => (
            <p key={i} className="break-words">
              <PickableText segments={segments} active={addWords} onPick={setPicked} />
            </p>
          ))}
        </Card>
      )}

      {stimulus?.kind === 'audio' && (
        <>
          <PracticePlayer
            src={audioUrl(stimulus.audio, stimulus.scriptHash)}
            durationSeconds={stimulus.durationSeconds}
            showCounter={false}
          />
          <Card as="section" className="space-y-1.5">
            <h2 className="text-sm font-extrabold">{t('review.transcript')}</h2>
            {stimulus.script.map((turn, i) => (
              <p key={i} className="text-sm break-words">
                <span className="font-semibold">{turn.speaker}:</span>{' '}
                <PickableText
                  segments={segmentsOf(turn.text)}
                  active={addWords}
                  onPick={setPicked}
                />
              </p>
            ))}
          </Card>
        </>
      )}

      <ol className="space-y-3">
        {rows(task).map((row) => {
          const result = score.items.find((i) => i.itemId === row.id);
          const status = result?.status ?? 'unanswered';
          const given = answers[row.id]?.trim();
          return (
            <Card
              as="li"
              key={row.id}
              data-status={status}
              className={`space-y-1 border-l-4 break-words ${STATUS_EDGE[status]}`}
            >
              <p className="font-semibold">
                {t('task.item', { id: row.id })}
                {row.prompt &&
                  (pickablePrompts ? (
                    <>
                      .{' '}
                      <PickableText
                        segments={segmentsOf(row.prompt)}
                        active={addWords}
                        onPick={setPicked}
                      />
                    </>
                  ) : (
                    `. ${row.prompt}`
                  ))}{' '}
                <span className={`text-sm font-extrabold ${STATUS_TEXT[status]}`}>
                  {t(`review.${status}`)}
                </span>
              </p>
              <p className="text-sm">
                {t('review.yourAnswer', {
                  answer: given ? row.given(given) : t('review.noAnswer'),
                })}
              </p>
              <p className="text-sm">{t('review.correctAnswer', { answer: row.correct })}</p>
              <p className="text-sm text-ink/75">{row.explanation}</p>
            </Card>
          );
        })}
      </ol>

      {picked && (
        <AddWordDialog
          key={`${picked.surface}-${picked.example ?? ''}`}
          pick={picked}
          task={task}
          onClose={closeDialog}
        />
      )}
    </div>
  );
}
