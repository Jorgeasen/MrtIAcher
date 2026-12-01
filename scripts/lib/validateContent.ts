import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { examSpecSchema } from '../../src/content/examSpec.ts';
import type { ExamSpec } from '../../src/content/examSpec.ts';
import { scriptHash } from '../../src/content/scriptHash.ts';
import { checkAgainstExamSpec, taskContentSchema } from '../../src/content/taskContent.ts';
import type { MatchingContent, TaskContent } from '../../src/content/taskContent.ts';
import { checkCefrLevel, joinTurns } from './cefrLevel.ts';
import { LEVELS } from '../../src/domain/types.ts';
import type { Level, ObjectiveActivity } from '../../src/domain/types.ts';

export interface ValidateOptions {
  contentDir: string;
  publicDir: string;
  /** Folder with b1.json and b2.json (defaults to content/exam-specs of the repo). */
  specsDir?: string;
}

export interface ValidateResult {
  errors: string[];
  examSpecs: number;
  taskFiles: number;
}

const repoRoot = join(import.meta.dirname, '..', '..');

// ---- Task content: content/<level>/<activity>/<id>.json ----
const ACTIVITY_DIRS: ObjectiveActivity[] = ['reading', 'listening'];
const wordCount = (text: string) =>
  text
    .replace(/\{\{gap:[^}]*\}\}/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
const readingWords = (task: TaskContent): number => {
  if (task.stimulus?.kind === 'text') {
    return task.stimulus.paragraphs.reduce((sum, p) => sum + wordCount(p.text), 0);
  }
  return task.type === 'matching' ? task.items.reduce((sum, i) => sum + wordCount(i.prompt), 0) : 0;
};
/** Everything a candidate reads or hears in the task, one sentence per line, for the level check. */
export const levelText = (task: TaskContent): string => {
  const { stimulus } = task;
  const parts: string[] = [];
  if (stimulus?.kind === 'text') parts.push(...stimulus.paragraphs.map((p) => p.text));
  if (stimulus?.kind === 'audio') parts.push(...stimulus.script.map((turn) => turn.text));
  switch (task.type) {
    case 'matching':
      parts.push(...task.options.map((o) => o.text), ...task.items.map((i) => i.prompt));
      break;
    case 'multiple-choice':
      for (const item of task.items) parts.push(item.prompt, ...item.options.map((o) => o.text));
      break;
    case 'sentence-completion':
      parts.push(...task.items.map((i) => i.prompt));
      break;
    case 'gapped-text':
      break;
  }
  return joinTurns(parts);
};
/**
 * True when the keys, taken in item order, are in strictly ascending option order (1-A, 2-B, 3-D…):
 * a pattern a candidate can spot and use without reading or listening. Needs at least 3 items.
 */
export const keysInOptionOrder = (task: MatchingContent): boolean => {
  const positions = task.items.map((item) => task.options.findIndex((o) => o.id === item.answer));
  return positions.length >= 3 && positions.every((p, i) => i === 0 || p > positions[i - 1]);
};
const listeningSeconds = (task: TaskContent, spec: ExamSpec): number | undefined => {
  const slot = spec.activities.listening.tasks.find((t) => t.id === task.slot);
  if (task.stimulus?.kind !== 'audio' || !slot) return undefined;
  return (
    (slot.readingTimeSeconds ?? 0) +
    2 * task.stimulus.durationSeconds +
    (slot.pauseBetweenPlaysSeconds ?? 0) +
    (slot.reviewTimeSeconds ?? 0)
  );
};

export function validateContent(options: ValidateOptions): ValidateResult {
  const { contentDir, publicDir } = options;
  const dir = options.specsDir ?? join(repoRoot, 'content', 'exam-specs');
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort();

  const errors: string[] = [];
  if (files.length === 0) errors.push('content/exam-specs: (root) — no exam-spec files found');
  const levelsSeen: string[] = [];
  const specs = new Map<Level, ExamSpec>();
  for (const file of files) {
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    } catch (error) {
      errors.push(
        `${file}: (invalid JSON) — ${error instanceof Error ? error.message : String(error)}`,
      );
      continue;
    }
    const result = examSpecSchema.safeParse(data);
    if (result.success) {
      const { level } = result.data;
      levelsSeen.push(level);
      specs.set(level, result.data);
      if (file !== `${level.toLowerCase()}.json`) {
        errors.push(
          `${file}: level — file name must be '${level.toLowerCase()}.json' for level ${level}`,
        );
      }
    } else {
      for (const issue of result.error.issues) {
        errors.push(`${file}: ${issue.path.join('.') || '(root)'} — ${issue.message}`);
      }
    }
  }

  if (files.length > 0) {
    for (const level of LEVELS) {
      const count = levelsSeen.filter((l) => l === level).length;
      if (count !== 1) {
        errors.push(
          `content/exam-specs: level — expected exactly one file for ${level}, found ${count}`,
        );
      }
    }
  }

  let taskFiles = 0;
  // Task ids are unique across the whole repo (the catalog keys tasks by bare id).
  const idFiles = new Map<string, string>();
  for (const level of LEVELS) {
    const spec = specs.get(level);
    const wordsBySlot = new Map<string, number>();
    const secondsBySlot = new Map<string, number>();
    for (const activity of ACTIVITY_DIRS) {
      const activityDir = join(contentDir, level.toLowerCase(), activity);
      if (!existsSync(activityDir)) continue;
      const names = readdirSync(activityDir)
        .filter((name) => name.endsWith('.json'))
        .sort();
      for (const name of names) {
        taskFiles += 1;
        const label = `${level.toLowerCase()}/${activity}/${name}`;
        const fail = (message: string) => errors.push(`${label}: ${message}`);
        let data: unknown;
        try {
          data = JSON.parse(readFileSync(join(activityDir, name), 'utf8'));
        } catch (error) {
          fail(`(invalid JSON) — ${error instanceof Error ? error.message : String(error)}`);
          continue;
        }
        const parsed = taskContentSchema.safeParse(data);
        if (!parsed.success) {
          for (const issue of parsed.error.issues) {
            fail(`${issue.path.join('.') || '(root)'} — ${issue.message}`);
          }
          continue;
        }
        const task = parsed.data;
        const firstFile = idFiles.get(task.id);
        if (firstFile) fail(`id — duplicate id '${task.id}' (also in ${firstFile})`);
        else idFiles.set(task.id, label);
        if (name !== `${task.id}.json`) fail(`id — '${task.id}' must match the file name`);
        if (task.level !== level)
          fail(`level — '${task.level}' does not match the folder '${level.toLowerCase()}'`);
        if (task.activity !== activity)
          fail(`activity — '${task.activity}' does not match the folder '${activity}'`);
        if (!spec) continue;
        for (const message of checkAgainstExamSpec(task, spec)) fail(message);
        if (task.type === 'matching' && keysInOptionOrder(task)) {
          fail(
            `items — keys of '${task.id}' are in option order (e.g. 1-A, 2-B…), so they can be guessed without the text; reorder the options`,
          );
        }
        const levelCheck = checkCefrLevel(levelText(task), level, {
          properNouns: task.properNouns,
          allowedWords: task.allowedWords,
        });
        if (!levelCheck.ok) fail(`level — text too hard for ${level}: ${levelCheck.details}`);

        if (task.stimulus?.kind === 'audio') {
          const { audio, scriptHash: hash, script } = task.stimulus;
          if (audio !== `content-audio/${level.toLowerCase()}/${task.id}.opus`) {
            fail(`stimulus.audio — must be 'content-audio/${level.toLowerCase()}/${task.id}.opus'`);
          }
          if (!existsSync(join(publicDir, audio))) {
            fail(`stimulus.audio — audio file '${audio}' not found in ${publicDir}`);
          }
          if (scriptHash(script) !== hash) {
            fail('stimulus.scriptHash — does not match the script (regenerate the audio)');
          }
          const slot = spec.activities.listening.tasks.find((t) => t.id === task.slot);
          const seconds = listeningSeconds(task, spec);
          if (seconds !== undefined) {
            secondsBySlot.set(task.slot, Math.max(secondsBySlot.get(task.slot) ?? 0, seconds));
            if (slot?.maxTaskMinutes !== undefined && seconds > slot.maxTaskMinutes * 60) {
              fail(
                `stimulus.durationSeconds — time budget ${seconds}s (reading + 2 x audio + pause + review) exceeds ${slot.maxTaskMinutes} min`,
              );
            }
          }
        }
        if (activity === 'reading') {
          wordsBySlot.set(task.slot, Math.max(wordsBySlot.get(task.slot) ?? 0, readingWords(task)));
        }
      }
    }
    const maxWords = spec?.activities.reading.maxWords;
    const totalWords = [...wordsBySlot.values()].reduce((a, b) => a + b, 0);
    if (maxWords !== undefined && totalWords > maxWords) {
      errors.push(
        `${level.toLowerCase()}/reading: words — the longest texts of each slot add up to ${totalWords} words, over the official maximum of ${maxWords}`,
      );
    }
    const listeningMinutes = spec?.activities.listening.durationMinutes;
    const totalSeconds = [...secondsBySlot.values()].reduce((a, b) => a + b, 0);
    if (listeningMinutes != null && totalSeconds > listeningMinutes * 60) {
      errors.push(
        `${level.toLowerCase()}/listening: time — the longest task of each slot adds up to ${totalSeconds}s, over the ${listeningMinutes} min of the activity`,
      );
    }
  }

  return { errors, examSpecs: files.length, taskFiles };
}
