import { z } from 'zod';
import { LEVELS } from '../domain/types';
import type { Level } from '../domain/types';

/**
 * Conectores de referencia de un nivel: `content/connectors/<level>.json` (lista propia). Esquema sin
 * Vite, para que validate:content (tsx) pueda importarlo; el cargador está en `connectors.ts`.
 */
export interface ConnectorList {
  level: Level;
  connectors: string[]; // en minúsculas, sin duplicados
}

const nonBlank = z.string().refine((s) => s.trim().length > 0, 'must not be blank');

export const connectorsSchema: z.ZodType<ConnectorList> = z
  .strictObject({
    level: z.enum(LEVELS),
    connectors: z.array(nonBlank).min(1),
  })
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    list.connectors.forEach((connector, index) => {
      const path = ['connectors', index];
      if (connector !== connector.toLowerCase()) {
        ctx.addIssue({ code: 'custom', path, message: `'${connector}' must be in lower case` });
      }
      if (connector !== connector.trim() || /\s{2,}/.test(connector)) {
        ctx.addIssue({ code: 'custom', path, message: `'${connector}' has extra spaces` });
      }
      if (seen.has(connector)) {
        ctx.addIssue({ code: 'custom', path, message: `duplicate '${connector}'` });
      }
      seen.add(connector);
    });
  });

const PATH = /^\/content\/connectors\/([^/]+)\.json$/;

/** `files`: ruta (`/content/connectors/b1.json`) → JSON ya parseado. */
export function createConnectors(files: Record<string, unknown>): Partial<Record<Level, string[]>> {
  const lists: Partial<Record<Level, string[]>> = {};
  for (const path of Object.keys(files).sort()) {
    const match = PATH.exec(path);
    if (!match) throw new Error(`${path}: path — expected /content/connectors/<level>.json`);
    const parsed = connectorsSchema.safeParse(files[path]);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `${i.path.join('.') || '(root)'} — ${i.message}`)
        .join('; ');
      throw new Error(`${path}: ${details}`);
    }
    const { level, connectors } = parsed.data;
    if (match[1] !== level.toLowerCase()) {
      throw new Error(`${path}: level — '${level}' does not match the file name`);
    }
    lists[level] = connectors;
  }
  return lists;
}
