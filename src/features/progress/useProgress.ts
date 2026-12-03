import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import { estimatedResult } from '../../domain/progress/estimate';
import { markHistory, type MarkPoint } from '../../domain/progress/history';
import type { MarkContext } from '../../domain/progress/marks';
import { practiceDays, streak } from '../../domain/progress/streak';
import type { ExamResult } from '../../domain/scoring';
import type { Activity, Level } from '../../domain/types';
import { useVocabOverview } from '../vocabulary/useVocabOverview';
import { buildMarkContext } from './markContext';
import { vocabCounts } from './progressHelpers';

const ATTEMPTS_LIMIT = 500;
const ACTIVITY_LIST = ['reading', 'listening', 'writing', 'speaking'] as const;

export type ProgressView =
  | { phase: 'loading' }
  | { phase: 'error'; retry: () => void }
  | {
      phase: 'ready';
      level: Level;
      now: number;
      ctx: MarkContext;
      /** Completed attempts of the target level. */
      attemptCount: number;
      estimate: { result: ExamResult; newerPending: Partial<Record<Activity, boolean>> };
      history: Record<Activity, MarkPoint[]>;
      days: Set<number>;
      streak: number;
      /** The decks load on demand: the summary waits for them (or offers a retry) on its own. */
      vocab: VocabView;
    };

export type VocabView =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | {
      status: 'ready';
      started: boolean;
      dueCount: number | undefined;
      learned: number;
      learning: number;
    };

/** Everything the Progress page shows, for the target level; recalculated when it changes. */
export function useProgress(): ProgressView {
  const repos = useRepositories();
  const content = useContent();
  const { settings, loaded } = useSettings();
  const overview = useVocabOverview();
  const level = settings.targetLevel;
  const [raw, setRaw] = useState<
    { attempts: Attempt[]; logs: { reviewedAt: number }[]; at: number } | 'error' | undefined
  >();
  const [version, setVersion] = useState(0);
  const { reload: reloadVocab } = overview;

  useEffect(() => {
    let active = true;
    Promise.all([
      ...ACTIVITY_LIST.map((a) => repos.attempts.listRecent(a, ATTEMPTS_LIMIT)),
      repos.vocab.listLogs(),
    ]).then(
      (parts) => {
        if (!active) return;
        const logs = parts[ACTIVITY_LIST.length] as { reviewedAt: number }[];
        const attempts = (parts.slice(0, ACTIVITY_LIST.length) as Attempt[][]).flat();
        setRaw({ attempts, logs, at: Date.now() });
      },
      (reason: unknown) => {
        console.error('Could not load the progress', reason);
        if (active) setRaw('error');
      },
    );
    return () => {
      active = false;
    };
  }, [repos, version]);

  // Reads again only what failed: the attempts and logs, the stored vocabulary, or both.
  const rawFailed = raw === 'error';
  const vocabFailed = overview.error;
  const retry = useCallback(() => {
    if (rawFailed) {
      setRaw(undefined);
      setVersion((v) => v + 1);
    }
    if (vocabFailed) reloadVocab();
  }, [rawFailed, vocabFailed, reloadVocab]);

  const ctx = useMemo(() => buildMarkContext(level, content), [level, content]);

  return useMemo<ProgressView>(() => {
    if (raw === 'error' || overview.error) return { phase: 'error', retry };
    if (!raw || !loaded || !overview.data) return { phase: 'loading' };
    const { attempts, logs, at } = raw;
    const ofLevel = attempts.filter((a) => a.level === level);
    const days = practiceDays(attempts, logs);
    const decks = overview.decks;
    let vocab: VocabView;
    if (decks.status === 'error') vocab = { status: 'error', retry: decks.retry };
    else if (decks.status === 'loading') vocab = { status: 'loading' };
    else {
      const wordIds = new Set([
        ...decks.decks.flatMap((d) => d.words.map((w) => w.id)),
        ...overview.data.ownWords.filter((w) => w.level === level).map((w) => w.id),
      ]);
      const counts = vocabCounts(overview.data.cards, wordIds);
      vocab = {
        status: 'ready',
        started: counts.learned + counts.learning > 0,
        dueCount: overview.dueCount,
        ...counts,
      };
    }
    return {
      phase: 'ready',
      level,
      now: at,
      ctx,
      attemptCount: ofLevel.length,
      estimate: estimatedResult(attempts, level, ctx),
      history: markHistory(attempts, level, ctx),
      days,
      streak: streak(days, at),
      vocab,
    };
  }, [
    raw,
    overview.data,
    overview.error,
    overview.dueCount,
    overview.decks,
    loaded,
    level,
    ctx,
    retry,
  ]);
}
