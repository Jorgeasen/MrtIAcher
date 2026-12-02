import { LEVELS } from '../domain/types';
import type { TaskRef } from '../domain/taskSelection';
import type { Level, ObjectiveActivity } from '../domain/types';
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

export interface ContentCatalog {
  listRefs(level: Level, activity: ContentActivity): TaskRef[];
  /** Solo tareas objetivas (reading, listening). */
  get(id: string): TaskContent | undefined;
  getWriting(id: string): WritingTaskContent | undefined;
  /** Tareas orales: monólogo, diálogo y mediación oral. */
  getSpeaking(id: string): SpeakingTaskContent | undefined;
}

const PATH = /^\/content\/(b1|b2)\/(reading|listening|writing|speaking|mediation)\/([^/]+)\.json$/;

/** `files`: ruta (`/content/b1/reading/b1-reading-matching-0001.json`) → JSON ya parseado. */
export function createContentCatalog(files: Record<string, unknown>): ContentCatalog {
  const objective = new Map<string, TaskContent>();
  const writing = new Map<string, WritingTaskContent>();
  const speaking = new Map<string, SpeakingTaskContent>();
  const paths = new Map<string, string>();

  for (const path of Object.keys(files).sort()) {
    const match = PATH.exec(path);
    if (!match) {
      throw new Error(
        `${path}: path — expected /content/<level>/<reading|listening|writing|speaking|mediation>/<id>.json`,
      );
    }
    const [, levelDir, activity, fileId] = match;
    const parsed =
      activity === 'writing'
        ? writingTaskSchema.safeParse(files[path])
        : activity === 'speaking' || activity === 'mediation'
          ? speakingTaskSchema.safeParse(files[path])
          : taskContentSchema.safeParse(files[path]);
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
    if (paths.has(task.id)) {
      problems.push(`id — duplicate id '${task.id}' (also in ${paths.get(task.id)})`);
    }
    if (problems.length > 0) throw new Error(`${path}: ${problems.join('; ')}`);
    if (task.activity === 'writing') writing.set(task.id, task);
    else if (task.activity === 'speaking' || task.activity === 'mediation') {
      speaking.set(task.id, task);
    } else objective.set(task.id, task);
    paths.set(task.id, path);
  }

  return {
    listRefs(level, activity) {
      return [...objective.values(), ...writing.values(), ...speaking.values()]
        .filter((t) => t.level === level && t.activity === activity)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map(({ id, slot, type, topic }) => ({ id, slot, type, topic }));
    },
    get(id) {
      return objective.get(id);
    },
    getWriting(id) {
      return writing.get(id);
    },
    getSpeaking(id) {
      return speaking.get(id);
    },
  };
}

export const defaultCatalog: ContentCatalog = createContentCatalog(
  // Vocabulary decks (`content/<level>/vocabulary/`) are not tasks: `vocabulary.ts` loads them.
  import.meta.glob(['/content/*/*/*.json', '!/content/*/vocabulary/*.json'], {
    eager: true,
    import: 'default',
  }),
);
