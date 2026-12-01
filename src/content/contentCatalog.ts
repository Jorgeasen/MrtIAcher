import { LEVELS } from '../domain/types';
import type { Level, ObjectiveActivity, ObjectiveTaskType } from '../domain/types';
import { taskContentSchema } from './taskContent';
import type { TaskContent } from './taskContent';

// Igual que en domain/taskSelection (la Task 2 lo mueve al dominio).
export interface TaskRef {
  id: string;
  slot: string;
  type: ObjectiveTaskType;
  topic: string;
}

export interface ContentCatalog {
  listRefs(level: Level, activity: ObjectiveActivity): TaskRef[];
  get(id: string): TaskContent | undefined;
}

const PATH = /^\/content\/(b1|b2)\/(reading|listening)\/([^/]+)\.json$/;

/** `files`: ruta (`/content/b1/reading/matching-0001.json`) → JSON ya parseado. */
export function createContentCatalog(files: Record<string, unknown>): ContentCatalog {
  const byId = new Map<string, TaskContent>();
  const paths = new Map<string, string>();

  for (const path of Object.keys(files).sort()) {
    const match = PATH.exec(path);
    if (!match) {
      throw new Error(`${path}: path — expected /content/<level>/<reading|listening>/<id>.json`);
    }
    const [, levelDir, activity, fileId] = match;
    const parsed = taskContentSchema.safeParse(files[path]);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `${i.path.join('.') || '(root)'} — ${i.message}`)
        .join('; ');
      throw new Error(`${path}: ${details}`);
    }
    const task = parsed.data;
    const problems: string[] = [];
    if (task.id !== fileId) problems.push(`id — '${task.id}' must match the file name '${fileId}'`);
    if (!LEVELS.some((l) => l === task.level) || task.level.toLowerCase() !== levelDir) {
      problems.push(`level — '${task.level}' does not match the path`);
    }
    if (task.activity !== activity) {
      problems.push(`activity — '${task.activity}' does not match the path`);
    }
    if (byId.has(task.id)) {
      problems.push(`id — duplicate id '${task.id}' (also in ${paths.get(task.id)})`);
    }
    if (problems.length > 0) throw new Error(`${path}: ${problems.join('; ')}`);
    byId.set(task.id, task);
    paths.set(task.id, path);
  }

  return {
    listRefs(level, activity) {
      return [...byId.values()]
        .filter((t) => t.level === level && t.activity === activity)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map(({ id, slot, type, topic }) => ({ id, slot, type, topic }));
    },
    get(id) {
      return byId.get(id);
    },
  };
}

export const defaultCatalog: ContentCatalog = createContentCatalog(
  import.meta.glob('/content/*/*/*.json', { eager: true, import: 'default' }),
);
