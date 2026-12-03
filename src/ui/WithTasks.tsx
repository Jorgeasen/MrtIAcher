import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaskLookup } from '../content/contentCatalog';
import { useTaskContent } from '../content/useTaskContent';
import { LoadError } from './LoadError';

/**
 * Loads the tasks `ids`, then renders `children` with them (loading text, or an error and retry).
 * `frame` wraps the loading and error states, e.g. in the screen's header.
 */
export function WithTasks({
  ids,
  children,
  frame = (node) => node,
}: {
  ids: readonly string[];
  children: (tasks: TaskLookup) => ReactNode;
  frame?: (node: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation();
  const loaded = useTaskContent(ids);
  if (loaded.status === 'loading') return frame(<p>{t('common.loading')}</p>);
  if (loaded.status === 'error') return frame(<LoadError onRetry={loaded.retry} />);
  return children(loaded.tasks);
}
