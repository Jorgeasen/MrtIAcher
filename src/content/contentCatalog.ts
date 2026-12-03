import type { TaskRef } from '../domain/taskSelection';
import type { Level, ObjectiveActivity } from '../domain/types';
import { contentIndex } from './contentIndex';
import { taskContentSchema } from './taskContent';
import type { TaskContent } from './taskContent';
import { speakingTaskSchema } from './speakingContent';
import type { SpeakingTaskContent } from './speakingContent';
import { writingTaskSchema } from './writingContent';
import type { WritingTaskContent } from './writingContent';

export type { TaskRef };

/**
 * Actividades con contenido en el catálogo: las objetivas, writing y las orales (speaking y la
 * mediación oral, en `mediation/`), todas de corrección externa.
 */
export type ContentActivity = ObjectiveActivity | 'writing' | 'speaking' | 'mediation';

export type AnyTaskContent = TaskContent | WritingTaskContent | SpeakingTaskContent;

/** What the index knows of a task without loading it. */
export interface TaskIndexEntry extends TaskRef {
  level: Level;
  activity: ContentActivity;
  title: string;
}

/** Synchronous, typed access to tasks that are already loaded. */
export interface TaskLookup {
  /** Solo tareas objetivas (reading, listening). */
  get(id: string): TaskContent | undefined;
  getWriting(id: string): WritingTaskContent | undefined;
  /** Tareas orales: monólogo, diálogo y mediación oral. */
  getSpeaking(id: string): SpeakingTaskContent | undefined;
}

export interface ContentCatalog {
  /** From the index: never loads a task body. */
  listRefs(level: Level, activity: ContentActivity): TaskRef[];
  /** Index entry of a task (title, slot, type…), without loading it. */
  findRef(id: string): TaskIndexEntry | undefined;
  /**
   * Loads, validates (Zod) and caches a task of any level; undefined when the id is unknown.
   * Rejects naming the file when it cannot be loaded or is invalid (a later call tries again).
   */
  load(id: string): Promise<AnyTaskContent | undefined>;
  loadObjective(id: string): Promise<TaskContent | undefined>;
  loadWriting(id: string): Promise<WritingTaskContent | undefined>;
  loadSpeaking(id: string): Promise<SpeakingTaskContent | undefined>;
  /** The task if it is already loaded (no request); undefined otherwise. */
  peek(id: string): AnyTaskContent | undefined;
}

export const isObjectiveTask = (t: AnyTaskContent | undefined): t is TaskContent =>
  t?.activity === 'reading' || t?.activity === 'listening';
export const isWritingTask = (t: AnyTaskContent | undefined): t is WritingTaskContent =>
  t?.activity === 'writing';
export const isSpeakingTask = (t: AnyTaskContent | undefined): t is SpeakingTaskContent =>
  t?.activity === 'speaking' || t?.activity === 'mediation';

/** A TaskLookup over a list of loaded tasks. */
export function taskLookup(tasks: Iterable<AnyTaskContent>): TaskLookup {
  const byId = new Map<string, AnyTaskContent>();
  for (const task of tasks) byId.set(task.id, task);
  return {
    get: (id) => {
      const task = byId.get(id);
      return isObjectiveTask(task) ? task : undefined;
    },
    getWriting: (id) => {
      const task = byId.get(id);
      return isWritingTask(task) ? task : undefined;
    },
    getSpeaking: (id) => {
      const task = byId.get(id);
      return isSpeakingTask(task) ? task : undefined;
    },
  };
}

const PATH = /^\/content\/(b1|b2)\/(reading|listening|writing|speaking|mediation)\/([^/]+)\.json$/;

export const taskPath = (entry: Pick<TaskIndexEntry, 'id' | 'level' | 'activity'>): string =>
  `/content/${entry.level.toLowerCase()}/${entry.activity}/${entry.id}.json`;

/** Validates a task file against its path (the checks validate:content also runs). */
export function parseTask(path: string, data: unknown): AnyTaskContent {
  const match = PATH.exec(path);
  if (!match) {
    throw new Error(
      `${path}: path — expected /content/<level>/<reading|listening|writing|speaking|mediation>/<id>.json`,
    );
  }
  const [, levelDir, activity, fileId] = match;
  const parsed =
    activity === 'writing'
      ? writingTaskSchema.safeParse(data)
      : activity === 'speaking' || activity === 'mediation'
        ? speakingTaskSchema.safeParse(data)
        : taskContentSchema.safeParse(data);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(root)'} — ${i.message}`)
      .join('; ');
    throw new Error(`${path}: ${details}`);
  }
  const task = parsed.data;
  const problems: string[] = [];
  if (task.id !== fileId) problems.push(`id — '${task.id}' must match the file name '${fileId}'`);
  if (task.level.toLowerCase() !== levelDir) {
    problems.push(`level — '${task.level}' does not match the path`);
  }
  if (task.activity !== activity) {
    problems.push(`activity — '${task.activity}' does not match the path`);
  }
  if (problems.length > 0) throw new Error(`${path}: ${problems.join('; ')}`);
  return task;
}

export interface ContentSource {
  index: readonly TaskIndexEntry[];
  /** File path (`/content/b1/reading/<id>.json`) → loader of its parsed JSON. */
  loaders: Record<string, () => Promise<unknown>>;
}

/** The catalog: the index answers the lists; bodies load on demand, validated and cached. */
export function createLazyContentCatalog({ index, loaders }: ContentSource): ContentCatalog {
  const entries = new Map(index.map((entry) => [entry.id, entry]));
  const pending = new Map<string, Promise<AnyTaskContent>>();
  const loaded = new Map<string, AnyTaskContent>();

  const load = (id: string): Promise<AnyTaskContent | undefined> => {
    const entry = entries.get(id);
    if (!entry) return Promise.resolve(undefined);
    const cached = pending.get(id);
    if (cached) return cached;
    const path = taskPath(entry);
    const loader = loaders[path];
    const promise = (async () => {
      if (!loader) throw new Error(`${path}: file not found`);
      const task = parseTask(path, await loader());
      loaded.set(id, task);
      return task;
    })();
    pending.set(id, promise);
    // A failed load is not cached: the next call (a retry) asks again.
    promise.catch(() => pending.delete(id));
    return promise;
  };

  return {
    listRefs(level, activity) {
      return index
        .filter((t) => t.level === level && t.activity === activity)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map(({ id, slot, type, topic }) => ({ id, slot, type, topic }));
    },
    findRef: (id) => entries.get(id),
    load,
    loadObjective: async (id) => {
      const task = await load(id);
      return isObjectiveTask(task) ? task : undefined;
    },
    loadWriting: async (id) => {
      const task = await load(id);
      return isWritingTask(task) ? task : undefined;
    },
    loadSpeaking: async (id) => {
      const task = await load(id);
      return isSpeakingTask(task) ? task : undefined;
    },
    peek: (id) => loaded.get(id),
  };
}

const text = (data: unknown, key: string): string => {
  const value =
    typeof data === 'object' && data !== null ? (data as Record<string, unknown>)[key] : undefined;
  return typeof value === 'string' ? value : '';
};

/**
 * Test-only: a catalog over in-memory fixture files (the app uses `createLazyContentCatalog` with
 * the index validated at build time). `files` maps a path
 * (`/content/b1/reading/b1-reading-matching-0001.json`) to its parsed JSON. The index comes from
 * the path and the raw fields, unchecked; each file is validated when it is loaded, as in the app,
 * so an invalid fixture is reported by `load`.
 */
export function createContentCatalog(files: Record<string, unknown>): ContentCatalog {
  const index: TaskIndexEntry[] = [];
  const paths = new Map<string, string>();
  for (const path of Object.keys(files).sort()) {
    const match = PATH.exec(path);
    if (!match) {
      throw new Error(
        `${path}: path — expected /content/<level>/<reading|listening|writing|speaking|mediation>/<id>.json`,
      );
    }
    const [, levelDir = '', activity, id = ''] = match;
    const first = paths.get(id);
    if (first) throw new Error(`${path}: id — duplicate id '${id}' (also in ${first})`);
    paths.set(id, path);
    const data = files[path];
    index.push({
      id,
      // Level and activity come from the path, which PATH has checked.
      level: levelDir.toUpperCase() as Level,
      activity: activity as ContentActivity,
      slot: text(data, 'slot'),
      // Unchecked on purpose (test fixtures): a wrong type only matters once `load` rejects it.
      type: text(data, 'type') as TaskRef['type'],
      topic: text(data, 'topic'),
      title: text(data, 'title'),
    });
  }
  const loaders = Object.fromEntries(
    Object.entries(files).map(([path, data]) => [path, () => Promise.resolve(data)]),
  );
  return createLazyContentCatalog({ index, loaders });
}

export const defaultCatalog: ContentCatalog = createLazyContentCatalog({
  index: contentIndex.tasks,
  // Lazy: one chunk per task file, fetched when the task is opened (and precached for offline).
  // Vocabulary decks (`content/<level>/vocabulary/`) are not tasks: `vocabulary.ts` loads them.
  loaders: import.meta.glob(['/content/*/*/*.json', '!/content/*/vocabulary/*.json'], {
    import: 'default',
  }),
});
