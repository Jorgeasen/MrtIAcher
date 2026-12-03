import { useTranslation } from 'react-i18next';
import type { Attempt } from '../../data/attempts';
import type { MockExam } from '../../data/mockExams';
import type { MarkContext } from '../../domain/progress/marks';
import { mediationPoints } from '../../domain/progress/marks';
import type { ExamResult } from '../../domain/scoring';
import type { Activity } from '../../domain/types';
import { speakingAttemptPath } from '../speaking/speakingHelpers';
import { writingAttemptPath } from '../writing/writingHelpers';

/** Where to register the marks of a pending activity (undefined when there is nothing to open). */
export function gradingPath(
  mock: MockExam,
  activity: Activity,
  attempts: readonly Attempt[],
  ctx: MarkContext,
): string | undefined {
  const attemptOf = (a: 'writing' | 'speaking') => {
    const id = mock.steps.find((s) => s.activity === a)?.attemptId;
    const found = attempts.find((x) => x.id === id);
    return found?.status === 'completed' ? found : undefined;
  };
  const writing = attemptOf('writing');
  const speaking = attemptOf('speaking');
  if (activity === 'writing') return writing && writingAttemptPath(writing.id);
  if (activity === 'speaking') return speaking && speakingAttemptPath(speaking.id);
  if (activity === 'mediation') {
    if (writing && mediationPoints(writing, ctx, 'coproduction') === undefined) {
      return writingAttemptPath(writing.id);
    }
    if (speaking && mediationPoints(speaking, ctx, 'oral-mediation') === undefined) {
      return speakingAttemptPath(speaking.id);
    }
  }
  return undefined;
}

/** "Apto" / "No apto" / "Pending" of a whole exam result. */
export function useOutcomeLabel() {
  const { t } = useTranslation();
  return (outcome: ExamResult['outcome']) => t(`mock.result.outcome.${outcome}`);
}
