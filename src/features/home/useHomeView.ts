import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSettings } from '../../app/settings/SettingsProvider';
import { useContent } from '../../content/ContentProvider';
import type { Attempt } from '../../data/attempts';
import { useRepositories } from '../../data/RepositoryProvider';
import type { Settings } from '../../data/settings';
import { daysUntil } from '../../domain/calendar';
import { mockResult } from '../../domain/progress/mockResult';
import { ACTIVITIES, type Activity, type Level } from '../../domain/types';
import { buildMarkContext } from '../progress/markContext';
import { holdingBack } from '../progress/progressHelpers';
import { useProgress } from '../progress/useProgress';

/** Mock exams read to find the newest one not abandoned. */
const MOCK_LOOKBACK = 20;

export type HomeFocus =
  { kind: 'low' | 'pending' | 'untried'; activity: Activity } | 'all-good' | 'no-data';

export type LastMock =
  | { status: 'completed'; id: string; passed: boolean | 'pending' }
  | { status: 'in-progress'; id: string }
  | null;

export type HomeMark = number | 'pending' | null;

export interface HomeHeader {
  name?: string;
  /** Local calendar days to the exam; null without a date or once it has passed. */
  daysLeft: number | null;
}

/** The greeting's name and the days to the exam, from the settings. */
export function headerFromSettings(
  settings: Pick<Settings, 'displayName' | 'examDate'>,
  now: Date,
): HomeHeader {
  return {
    ...(settings.displayName !== undefined ? { name: settings.displayName } : {}),
    daysLeft: settings.examDate ? daysUntil(settings.examDate, now) : null,
  };
}

export type HomeView =
  | { phase: 'loading' }
  | { phase: 'error'; retry: () => void }
  | (HomeHeader & {
      phase: 'ready';
      /**
       * Cards for today's vocabulary session; undefined while the decks load, 'error' when they
       * could not be loaded (then `dueRetry` loads them again).
       */
      dueCount: number | 'error' | undefined;
      dueRetry?: () => void;
      focus: HomeFocus;
      lastMock: LastMock;
      marks: Record<Activity, HomeMark>;
      minPerActivity: number;
    });

type MockState = { level: Level; mock: LastMock } | 'error' | undefined;

/** Everything the Home screen shows, for the target level. */
export function useHomeView(): HomeView {
  const repos = useRepositories();
  const content = useContent();
  const { settings } = useSettings();
  const progress = useProgress();
  const level = settings.targetLevel;
  const [mockState, setMockState] = useState<MockState>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    async function load(): Promise<LastMock> {
      const recent = await repos.mockExams.listRecent(MOCK_LOOKBACK, level);
      const mock = recent.find((m) => m.status !== 'abandoned');
      if (!mock) return null;
      if (mock.status !== 'completed') return { status: 'in-progress', id: mock.id };
      const ids = mock.steps.flatMap((s) => (s.attemptId !== undefined ? [s.attemptId] : []));
      const found = await Promise.all(ids.map((id) => repos.attempts.get(id)));
      const attempts = found.filter((a): a is Attempt => a !== undefined);
      const { outcome } = mockResult(mock, attempts, buildMarkContext(mock.level, content));
      return {
        status: 'completed',
        id: mock.id,
        passed: outcome === 'pending' ? 'pending' : outcome === 'apto',
      };
    }
    load().then(
      (mock) => {
        if (active) setMockState({ level, mock });
      },
      (reason: unknown) => {
        console.error('Could not load the last mock exam', reason);
        if (active) setMockState('error');
      },
    );
    return () => {
      active = false;
    };
  }, [repos, content, level, version]);

  const progressRetry = progress.phase === 'error' ? progress.retry : undefined;
  const mockFailed = mockState === 'error';
  const retry = useCallback(() => {
    if (mockFailed) {
      setMockState(undefined);
      setVersion((v) => v + 1);
    }
    progressRetry?.();
  }, [mockFailed, progressRetry]);

  return useMemo<HomeView>(() => {
    if (progress.phase === 'error' || mockFailed) return { phase: 'error', retry };
    if (progress.phase === 'loading' || mockState === undefined || mockState.level !== level) {
      return { phase: 'loading' };
    }
    const { result, untried } = progress.estimate;
    const rule = progress.ctx.spec.passRule;
    const noData = progress.attemptCount === 0;
    const marks = {} as Record<Activity, HomeMark>;
    for (const activity of ACTIVITIES) {
      const { mark } = result.activities[activity];
      // An untried skill has no mark yet; 'pending' is kept for marks waiting to be entered.
      marks[activity] =
        typeof mark === 'number' ? mark : mark === 'pending' && !untried[activity] ? mark : null;
    }
    const back = holdingBack(result, rule, untried);
    const { vocab } = progress;
    return {
      phase: 'ready',
      ...headerFromSettings(settings, new Date()),
      ...(vocab.status === 'error'
        ? { dueCount: 'error', dueRetry: vocab.retry }
        : { dueCount: vocab.status === 'ready' ? vocab.dueCount : undefined }),
      focus: noData ? 'no-data' : (back ?? 'all-good'),
      lastMock: mockState.mock,
      marks,
      minPerActivity: rule.minPerActivity,
    };
  }, [progress, mockState, mockFailed, level, retry, settings]);
}
