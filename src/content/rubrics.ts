import type { Level } from '../domain/types';
import { rubricSchema } from './rubric';
import type { Rubric } from './rubric';

export type { Rubric };

const PATH = /^\/content\/rubrics\/([^/]+)\.json$/;

/** `files`: ruta (`/content/rubrics/b1.json`) → JSON ya parseado. */
export function createRubrics(files: Record<string, unknown>): Partial<Record<Level, Rubric>> {
  const rubrics: Partial<Record<Level, Rubric>> = {};
  for (const path of Object.keys(files).sort()) {
    const match = PATH.exec(path);
    if (!match) throw new Error(`${path}: path — expected /content/rubrics/<level>.json`);
    const parsed = rubricSchema.safeParse(files[path]);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `${i.path.join('.') || '(root)'} — ${i.message}`)
        .join('; ');
      throw new Error(`${path}: ${details}`);
    }
    const rubric = parsed.data;
    if (match[1] !== rubric.level.toLowerCase()) {
      throw new Error(`${path}: level — '${rubric.level}' does not match the file name`);
    }
    rubrics[rubric.level] = rubric;
  }
  return rubrics;
}

const rubrics = createRubrics(
  import.meta.glob('/content/rubrics/*.json', { eager: true, import: 'default' }),
);

/** Rúbrica de un nivel; `undefined` si aún no existe (validate:content exige una si hay writing). */
export function getRubric(level: Level): Rubric | undefined {
  return rubrics[level];
}
