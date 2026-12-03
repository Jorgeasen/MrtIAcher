import { useEffect, useMemo, useState } from 'react';
import { useContent } from '../../content/ContentProvider';
import type { Attempt } from '../../data/attempts';
import type { MockExam } from '../../data/mockExams';
import { useRepositories } from '../../data/RepositoryProvider';
import type { MarkContext } from '../../domain/progress/marks';
import { mockResult } from '../../domain/progress/mockResult';
import type { ExamResult } from '../../domain/scoring';
import { buildMarkContext } from '../progress/markContext';

export type MockResultView =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'ready'; result: ExamResult; attempts: Attempt[]; ctx: MarkContext };

/**
 * The result of one mock exam, from the attempts its steps point to. It is read again on mount
 * and whenever the window gets focus or becomes visible, so marks registered elsewhere show up.
 */
export function useMockResult(mock: MockExam): MockResultView {
  const repos = useRepositories();
  const content = useContent();
  const ctx = useMemo(() => buildMarkContext(mock.level, content), [mock.level, content]);
  const [view, setView] = useState<MockResultView>({ phase: 'loading' });

  useEffect(() => {
    let active = true;
    function load() {
      const ids = mock.steps.flatMap((s) => (s.attemptId !== undefined ? [s.attemptId] : []));
      Promise.all(ids.map((id) => repos.attempts.get(id))).then(
        (found) => {
          if (!active) return;
          const attempts = found.filter((a): a is Attempt => a !== undefined);
          setView({ phase: 'ready', result: mockResult(mock, attempts, ctx), attempts, ctx });
        },
        (error: unknown) => {
          console.error('Could not load the mock exam result', error);
          if (active) setView((v) => (v.phase === 'ready' ? v : { phase: 'error' }));
        },
      );
    }
    function onVisible() {
      if (document.visibilityState === 'visible') load();
    }
    load();
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [repos, mock, ctx]);

  return view;
}
