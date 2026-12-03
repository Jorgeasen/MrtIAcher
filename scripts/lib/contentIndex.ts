import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

/**
 * The content index: what the lists need (ids, slots, types, topics, titles; deck word counts)
 * without the task and deck bodies. The app imports it as `virtual:content-index`, built from
 * `content/` on every build (and kept up to date by the dev server), so it can never be stale.
 * The bodies load on demand, one chunk per JSON file (see `src/content/contentCatalog.ts`).
 */
export interface ContentIndexTask {
  id: string;
  level: string;
  activity: string;
  slot: string;
  type: string;
  topic: string;
  title: string;
}

export interface ContentIndexDeck {
  id: string;
  level: string;
  topic: string;
  title: string;
  wordCount: number;
}

export interface ContentIndex {
  tasks: ContentIndexTask[];
  decks: ContentIndexDeck[];
}

export const VIRTUAL_ID = 'virtual:content-index';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const TASK_DIRS = ['reading', 'listening', 'writing', 'speaking', 'mediation'];
const LEVEL_DIR = /^b\d$/;

const stringField = (data: Record<string, unknown>, key: string, file: string): string => {
  const value = data[key];
  if (typeof value !== 'string') {
    throw new Error(`${file}: ${key} — expected a string (run pnpm validate:content)`);
  }
  return value;
};

const readObject = (file: string): Record<string, unknown> => {
  const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error(`${file}: (root) — expected an object`);
  }
  return data as Record<string, unknown>;
};

const jsonFiles = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith('.json'))
        .sort()
        .map((name) => join(dir, name))
    : [];

/** Reads every task and deck under `contentDir` (`<level>/<activity>/<id>.json`). */
export function buildContentIndex(contentDir: string): ContentIndex {
  const tasks: ContentIndexTask[] = [];
  const decks: ContentIndexDeck[] = [];
  const levels = existsSync(contentDir)
    ? readdirSync(contentDir)
        .filter((name) => LEVEL_DIR.test(name))
        .sort()
    : [];
  for (const levelDir of levels) {
    for (const activity of TASK_DIRS) {
      for (const file of jsonFiles(join(contentDir, levelDir, activity))) {
        const data = readObject(file);
        tasks.push({
          id: stringField(data, 'id', file),
          level: stringField(data, 'level', file),
          activity: stringField(data, 'activity', file),
          slot: stringField(data, 'slot', file),
          type: stringField(data, 'type', file),
          topic: stringField(data, 'topic', file),
          title: stringField(data, 'title', file),
        });
      }
    }
    for (const file of jsonFiles(join(contentDir, levelDir, 'vocabulary'))) {
      const data = readObject(file);
      const words = data.words;
      if (!Array.isArray(words)) throw new Error(`${file}: words — expected an array`);
      decks.push({
        id: stringField(data, 'id', file),
        level: stringField(data, 'level', file),
        topic: stringField(data, 'topic', file),
        title: stringField(data, 'title', file),
        wordCount: words.length,
      });
    }
  }
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  return { tasks: tasks.sort(byId), decks: decks.sort(byId) };
}

/** Vite plugin that serves `virtual:content-index` from `contentDir`. */
export function contentIndexPlugin(contentDir: string): Plugin {
  const isContentJson = (file: string) => {
    const rel = relative(contentDir, file);
    return !rel.startsWith('..') && rel.split(sep).length === 3 && rel.endsWith('.json');
  };
  return {
    name: 'mrtiacher:content-index',
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_ID) return undefined;
      const index = buildContentIndex(contentDir);
      return `export default ${JSON.stringify(index)};`;
    },
    configureServer(server) {
      // A content file added, removed or edited: rebuild the index and reload the page.
      const refresh = (file: string) => {
        if (!isContentJson(file)) return;
        const module = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (module) server.moduleGraph.invalidateModule(module);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.add(contentDir);
      server.watcher.on('add', refresh);
      server.watcher.on('unlink', refresh);
      server.watcher.on('change', refresh);
    },
  };
}
