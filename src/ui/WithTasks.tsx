import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaskLookup } from '../content/contentCatalog';
import { useTaskContent } from '../content/useTaskContent';
import { LoadError } from './LoadError';

/** Loads the tasks `ids`, then renders `children` with them (loading text, or an error and retry). */
export function WithTasks({
  ids,
  children,
}: {
  ids: readonly string[];
  children: (tasks: TaskLookup) => ReactNode;
}) {
  const { t } = useTranslation();
  const loaded = useTaskContent(ids);
  if (loaded.status === 'loading') return <p>{t('common.loading')}</p>;
  if (loaded.status === 'error') return <LoadError onRetry={loaded.retry} />;
  return children(loaded.tasks);
}
