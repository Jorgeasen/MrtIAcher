import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useSettings } from '../../app/settings/SettingsProvider';
import type { Attempt } from '../../data/attempts';
import { isOpenMock, type MockExam } from '../../data/mockExams';
import type { Repositories } from '../../data/repositories';
import { useRepositories } from '../../data/RepositoryProvider';
import { abandoned } from '../practice/attemptHelpers';
import type { MockSectionMode } from '../section/sectionMock';
import {
  abandonMock,
  canOpenStep,
  completeStep,
  countAsAbsent,
  mockPath,
  newMockExam,
  startOral,
  stepState,
  withStepAttempt,
} from './mockHelpers';

/** Abandons the mock exam and the section of its current step, if one is in progress. */
async function abandonWithStep(repos: Repositories, mock: MockExam): Promise<MockExam> {
  const step = mock.steps[mock.current];
  if (step) {
    const inProgress = await repos.attempts.getInProgressForMock(mock.id, step.activity);
    if (inProgress) await repos.attempts.save(abandoned(inProgress));
  }
  const next = abandonMock(mock);
  await repos.mockExams.save(next);
  return next;
}

/** The attempt that carries the current step: the recorded one, else the mock's own in progress. */
async function currentStepAttempt(
  repos: Repositories,
  mock: MockExam,
): Promise<Attempt | undefined> {
  const step = mock.steps[mock.current];
  if (!step || step.absent || !isOpenMock(mock)) return undefined;
  if (step.attemptId) {
    const recorded = await repos.attempts.get(step.attemptId);
    if (recorded) return recorded;
  }
  return repos.attempts.getInProgressForMock(mock.id, step.activity);
}

export type OpenMockView =
  { phase: 'loading' } | { phase: 'error' } | { phase: 'ready'; open: MockExam | undefined };

/** The mock exam home: the open mock exam (at most one), starting one and abandoning it. */
export function useOpenMock() {
  const repos = useRepositories();
  const { settings, loaded } = useSettings();
  const [found, setFound] = useState<OpenMockView>({ phase: 'loading' });
  const [busy, setBusy] = useState(false);
  const startingRef = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    repos.mockExams.getOpen().then(
      (open) => {
        if (active) setFound({ phase: 'ready', open });
      },
      (error: unknown) => {
        console.error('Could not load the open mock exam', error);
        if (active) setFound({ phase: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [repos]);

  /** Creates a mock exam, unless one is already open (then returns undefined and shows it). */
  async function start(): Promise<MockExam | undefined> {
    if (startingRef.current) return undefined;
    startingRef.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const open = await repos.mockExams.getOpen();
      if (open) {
        setFound({ phase: 'ready', open });
        return undefined;
      }
      const mock = newMockExam(settings.targetLevel, Date.now());
      await repos.mockExams.save(mock);
      setFound({ phase: 'ready', open: mock });
      return mock;
    } catch (error) {
      console.error('Could not start the mock exam', error);
      setFailed(true);
      return undefined;
    } finally {
      startingRef.current = false;
      setBusy(false);
    }
  }

  async function abandon(mock: MockExam): Promise<boolean> {
    setFailed(false);
    try {
      await abandonWithStep(repos, mock);
      setFound({ phase: 'ready', open: undefined });
      return true;
    } catch (error) {
      console.error('Could not abandon the mock exam', error);
      setFailed(true);
      return false;
    }
  }

  // Not ready until the settings are read: the new mock takes the target level.
  const view: OpenMockView = found.phase === 'ready' && !loaded ? { phase: 'loading' } : found;
  return { view, start, abandon, busy, failed };
}

export type MockExamView =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'notFound' }
  | { phase: 'ready'; mock: MockExam; stepAttempt: Attempt | undefined };

/**
 * One mock exam with the attempt of its current step. A step whose section was handed in but
 * not recorded in the mock (the app closed in between) is recorded and advanced when loading.
 */
export function useMockExam(mockId: string | undefined) {
  const repos = useRepositories();
  const [view, setView] = useState<MockExamView>({ phase: 'loading' });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    async function load(): Promise<MockExamView> {
      let mock = mockId ? await repos.mockExams.get(mockId) : undefined;
      if (!mock) return { phase: 'notFound' };
      let stepAttempt = await currentStepAttempt(repos, mock);
      while (stepAttempt?.status === 'completed') {
        const next = completeStep(mock, stepAttempt, stepAttempt.finishedAt ?? Date.now());
        if (next === mock) break;
        await repos.mockExams.save(next);
        mock = next;
        stepAttempt = await currentStepAttempt(repos, mock);
      }
      return { phase: 'ready', mock, stepAttempt };
    }
    load().then(
      (loaded) => {
        if (active) setView(loaded);
      },
      (error: unknown) => {
        console.error('Could not load the mock exam', error);
        if (active) setView({ phase: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [repos, mockId]);

  async function apply(change: (mock: MockExam) => Promise<MockExam>): Promise<boolean> {
    if (view.phase !== 'ready') return false;
    setFailed(false);
    try {
      const mock = await change(view.mock);
      setView({ phase: 'ready', mock, stepAttempt: await currentStepAttempt(repos, mock) });
      return true;
    } catch (error) {
      console.error('Could not save the mock exam', error);
      setFailed(true);
      return false;
    }
  }

  async function save(mock: MockExam): Promise<MockExam> {
    await repos.mockExams.save(mock);
    return mock;
  }

  return {
    view,
    /** A save failed (the screen shows a warning; nothing changed). */
    failed,
    /** "Count it as not taken": the current step is absent and the mock exam goes on. */
    countAbsent: () => apply((mock) => save(countAsAbsent(mock, Date.now()))),
    /** "Do the oral part now". */
    startOral: () => apply((mock) => save(startOral(mock))),
    abandon: () => apply((mock) => abandonWithStep(repos, mock)),
  };
}

export type MockStepView =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'closed' }
  | { phase: 'ready'; mock: MockExam; index: number };

/**
 * The step route: the mock exam when step `index` can be opened now, and the mock mode for its
 * section page. Starting records the attempt in the step; handing in records it, advances the
 * mock exam and goes back to the mock exam screen.
 */
export function useMockStep(mockId: string | undefined, rawIndex: string | undefined) {
  const repos = useRepositories();
  const navigate = useNavigate();
  const [view, setView] = useState<MockStepView>({ phase: 'loading' });
  const index = Number(rawIndex);
  // Saves of the mock exam run one after another: the start is recorded before the hand-in reads
  // the mock, and a repeated hand-in finds the mock already advanced (and changes nothing).
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    async function load(): Promise<MockStepView> {
      const mock = mockId ? await repos.mockExams.get(mockId) : undefined;
      if (!mock || !Number.isInteger(index) || !canOpenStep(mock, index)) {
        return { phase: 'closed' };
      }
      // A step whose section was already handed in is not opened again: the mock exam screen
      // records it and moves on.
      if (stepState(await currentStepAttempt(repos, mock)) === 'done') return { phase: 'closed' };
      return { phase: 'ready', mock, index };
    }
    load().then(
      (loaded) => {
        if (active) setView(loaded);
      },
      (error: unknown) => {
        console.error('Could not load the mock exam', error);
        if (active) setView({ phase: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [repos, mockId, index]);

  const backToMock = useCallback(() => {
    if (mockId) void navigate(mockPath(mockId), { replace: true });
  }, [mockId, navigate]);

  const mode = useMemo((): MockSectionMode | undefined => {
    if (view.phase !== 'ready') return undefined;
    const { mock } = view;
    return {
      mockExamId: mock.id,
      level: mock.level,
      backPath: mockPath(mock.id),
      onStarted: (attempt) => {
        queue.current = queue.current
          .then(async () => {
            const fresh = await repos.mockExams.get(mock.id);
            if (fresh && canOpenStep(fresh, view.index)) {
              await repos.mockExams.save(withStepAttempt(fresh, view.index, attempt.id));
            }
          })
          .catch((error: unknown) => {
            // The mock screen still finds the section through its mockExamId.
            console.error('Could not record the step in the mock exam', error);
          });
      },
      onFinished: (attempt) => {
        queue.current = queue.current
          .then(async () => {
            const fresh = await repos.mockExams.get(mock.id);
            if (fresh) {
              const next = completeStep(fresh, attempt, Date.now());
              if (next !== fresh) await repos.mockExams.save(next);
            }
          })
          .catch((error: unknown) => {
            // The mock screen records a handed-in step when it loads.
            console.error('Could not advance the mock exam', error);
          })
          .finally(backToMock);
      },
      onLeave: backToMock,
    };
  }, [view, repos, backToMock]);

  return { view, mode };
}
