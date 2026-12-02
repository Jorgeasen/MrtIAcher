import { useTranslation } from 'react-i18next';
import type { TaskContent } from '../../content/taskContent';
import type { Attempt } from '../../data/attempts';
import type { TaskScore } from '../../domain/taskScoring';
import { audioUrl } from '../listening/audioUrl';
import { PracticePlayer } from '../listening/PracticePlayer';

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
  return (
    <div className="space-y-4">
      <section className="space-y-1 rounded border border-slate-200 bg-white p-3">
        <p className="text-lg font-semibold">
          {t('review.summary', { correct: score.correct, max: score.maxPoints })}
        </p>
        <p className="text-sm">{t('review.extra', { n: score.extraAnswers })}</p>
        <p className="text-sm">
          {t('review.points', { points: score.points, max: score.maxPoints })}
        </p>
      </section>

      {stimulus?.kind === 'audio' && (
        <>
          <PracticePlayer
            src={audioUrl(stimulus.audio, stimulus.scriptHash)}
            durationSeconds={stimulus.durationSeconds}
            showCounter={false}
          />
          <section className="space-y-1 rounded border border-slate-200 bg-white p-3">
            <h2 className="text-sm font-semibold">{t('review.transcript')}</h2>
            {stimulus.script.map((turn, i) => (
              <p key={i} className="text-sm break-words">
                <span className="font-semibold">{turn.speaker}:</span> {turn.text}
              </p>
            ))}
          </section>
        </>
      )}

      <ol className="space-y-3">
        {rows(task).map((row) => {
          const result = score.items.find((i) => i.itemId === row.id);
          const status = result?.status ?? 'unanswered';
          const given = answers[row.id]?.trim();
          return (
            <li
              key={row.id}
              data-status={status}
              className="space-y-1 rounded border border-slate-200 bg-white p-3 break-words"
            >
              <p className="font-medium">
                {t('task.item', { id: row.id })}
                {row.prompt ? `. ${row.prompt}` : ''}{' '}
                <span
                  className={`text-sm ${status === 'correct' ? 'text-green-700' : 'text-red-700'}`}
                >
                  {t(`review.${status}`)}
                </span>
              </p>
              <p className="text-sm">
                {t('review.yourAnswer', {
                  answer: given ? row.given(given) : t('review.noAnswer'),
                })}
              </p>
              <p className="text-sm">{t('review.correctAnswer', { answer: row.correct })}</p>
              <p className="text-sm text-slate-600">{row.explanation}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
