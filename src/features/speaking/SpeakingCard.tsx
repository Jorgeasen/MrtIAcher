import { useTranslation } from 'react-i18next';
import type { TaskSpec } from '../../content/examSpec';
import type { SpeakingTaskContent } from '../../content/speakingContent';
import { Card } from '../../ui/Card';
import { Chip } from '../../ui/Chip';
import { skillTheme } from '../../ui/skills';
import { speakingMinutesRange } from './speakingHelpers';
import { InfographicCard } from '../writing/InfographicCard';

/**
 * The task card as the candidate sees it. What is only for the examiner (the partner's role in the
 * dialogue, the mediation key) is never shown. With the slot's spec it also says how long to speak,
 * so the candidate knows before starting.
 */
export function SpeakingCard({ task, spec }: { task: SpeakingTaskContent; spec?: TaskSpec }) {
  const { t, i18n } = useTranslation();
  const minutes = spec ? speakingMinutesRange(spec, i18n.language) : null;
  const theme = skillTheme(task.activity);
  const label = `text-sm font-extrabold ${theme.accent}`;
  return (
    <Card as="section" className="min-w-0 space-y-3 overflow-hidden break-words">
      <div aria-hidden="true" className={`-mx-4 -mt-4 h-1.5 ${theme.strip}`} />
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip>{t(`taskType.${task.type}`)}</Chip>
        {minutes && <Chip>{t('speaking.card.speakingTime', { minutes })}</Chip>}
      </div>
      <p>{task.instructions}</p>
      {task.type === 'oral-monologue' && (
        <div className="space-y-1">
          <h2 className={label}>{t('speaking.card.questions')}</h2>
          <ol className="list-decimal space-y-1 pl-5">
            {task.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        </div>
      )}
      {task.type === 'oral-dialogue' && (
        <>
          <div className="space-y-1">
            <h2 className={label}>{t('speaking.card.situation')}</h2>
            <p>{task.situation}</p>
          </div>
          <div className="space-y-1">
            <h2 className={label}>{t('speaking.card.yourRole')}</h2>
            <p>{task.roles.candidateA}</p>
          </div>
          <div className="space-y-1">
            <h2 className={label}>{t('speaking.card.goals')}</h2>
            <ul className="list-disc space-y-1 pl-5">
              {task.goals.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>
        </>
      )}
      {task.type === 'oral-mediation' && (
        <>
          <div className="space-y-1">
            <h2 className={label}>{t('speaking.card.situation')}</h2>
            <p>{task.situation}</p>
          </div>
          <div className="space-y-1">
            <h2 className={label}>{t('speaking.card.recipient')}</h2>
            <p>{task.recipient}</p>
          </div>
          <div className="space-y-1">
            <h2 className={label}>{t('speaking.card.focus')}</h2>
            <p>{task.mediationFocus}</p>
          </div>
          <InfographicCard infographic={task.infographic} embedded />
        </>
      )}
    </Card>
  );
}
