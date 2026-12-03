import { parseTask, taskLookup, type TaskLookup } from '../content/contentCatalog';

/** Fixture tasks, validated now (synchronously), for tests that need task bodies directly. */
export function lookupOf(files: Record<string, unknown>): TaskLookup {
  return taskLookup(Object.entries(files).map(([path, data]) => parseTask(path, data)));
}
