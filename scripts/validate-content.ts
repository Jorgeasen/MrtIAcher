import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { examSpecSchema } from '../src/content/examSpec.ts';
import type { ExamSpec } from '../src/content/examSpec.ts';
import { scriptHash } from '../src/content/scriptHash.ts';
import { checkAgainstExamSpec, taskContentSchema } from '../src/content/taskContent.ts';
import type { TaskContent } from '../src/content/taskContent.ts';
import { checkCefrLevel, joinTurns } from './lib/cefrLevel.ts';
import { LEVELS } from '../src/domain/types.ts';
import type { Level, ObjectiveActivity } from '../src/domain/types.ts';

const root = join(import.meta.dirname, '..');
// Overridable (CLI args or env) so that failure demos can run on a copy of the content.
const contentDir = resolve(process.argv[2] ?? process.env.CONTENT_DIR ?? join(root, 'content'));
const publicDir = resolve(process.argv[3] ?? process.env.PUBLIC_DIR ?? join(root, 'public'));

const dir = join(root, 'content', 'exam-specs');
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
const levelText = (task: TaskContent): string => {
  const { stimulus } = task;
  if (stimulus?.kind === 'text') return joinTurns(stimulus.paragraphs.map((p) => p.text));
  if (stimulus?.kind === 'audio') return joinTurns(stimulus.script.map((turn) => turn.text));
  return task.type === 'matching' ? joinTurns(task.items.map((item) => item.prompt)) : '';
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

let taskFiles = 0;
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
      if (name !== `${task.id}.json`) fail(`id — '${task.id}' must match the file name`);
      if (task.level !== level)
        fail(`level — '${task.level}' does not match the folder '${level.toLowerCase()}'`);
      if (task.activity !== activity)
        fail(`activity — '${task.activity}' does not match the folder '${activity}'`);
      if (!spec) continue;
      for (const message of checkAgainstExamSpec(task, spec)) fail(message);
      const levelCheck = checkCefrLevel(levelText(task), level, {
        properNouns: task.properNouns,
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

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`validate:content OK (${files.length} exam specs, ${taskFiles} task files)`);
