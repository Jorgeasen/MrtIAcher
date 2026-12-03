import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { examSpecSchema, gradedCriteria } from '../../src/content/examSpec.ts';
import { connectorsSchema } from '../../src/content/connectorList.ts';
import { rubricSchema } from '../../src/content/rubric.ts';
import type { Rubric } from '../../src/content/rubric.ts';
import {
  checkWritingAgainstExamSpec,
  writingTaskSchema,
} from '../../src/content/writingContent.ts';
import type { WritingTaskContent } from '../../src/content/writingContent.ts';
import {
  checkSpeakingAgainstExamSpec,
  speakingTaskSchema,
} from '../../src/content/speakingContent.ts';
import type { SpeakingTaskContent } from '../../src/content/speakingContent.ts';
import type { ExamSpec } from '../../src/content/examSpec.ts';
import { checkAgainstExamSpec, taskContentSchema } from '../../src/content/taskContent.ts';
import type { MatchingContent, TaskContent } from '../../src/content/taskContent.ts';
import { audioScriptHash } from './audioPlan.ts';
import { checkCefrLevel, joinTurns, LEVEL_RANK, wordRank } from './cefrLevel.ts';
import { vocabularyDeckSchema } from '../../src/content/vocabularyDeck.ts';
import { LEVELS } from '../../src/domain/types.ts';
import type { Level, ObjectiveActivity, OralTaskType } from '../../src/domain/types.ts';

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
  rubrics: number;
  connectors: number;
  decks: number;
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
/** Everything a candidate reads in a writing task, one sentence per line, for the level check. */
export const writingLevelText = (task: WritingTaskContent): string => {
  const parts: string[] = [task.instructions, ...task.points];
  if (task.type === 'written-coproduction-mediation') {
    const { input, infographic } = task;
    parts.push(input.body, infographic.title, infographic.source);
    for (const section of infographic.sections) parts.push(section.heading, ...section.facts);
  }
  return joinTurns(parts);
};
/**
 * What a candidate reads in an oral task, one sentence per line, for the level check. Leaves out
 * `roles.candidateB` and `mediationKey`: only Claude (partner and examiner) reads them.
 */
export const speakingLevelText = (task: SpeakingTaskContent): string => {
  const parts: string[] = [task.instructions];
  switch (task.type) {
    case 'oral-monologue':
      parts.push(...task.questions);
      break;
    case 'oral-dialogue':
      parts.push(task.situation, task.roles.candidateA, ...task.goals);
      break;
    case 'oral-mediation': {
      const { infographic } = task;
      parts.push(task.recipient, task.situation, infographic.title, infographic.source);
      for (const section of infographic.sections) parts.push(section.heading, ...section.facts);
      parts.push(task.mediationFocus);
      break;
    }
  }
  return joinTurns(parts);
};
const readJson = (path: string): { data: unknown } | { error: string } => {
  try {
    return { data: JSON.parse(readFileSync(path, 'utf8')) as unknown };
  } catch (error) {
    return {
      error: `(invalid JSON) — ${error instanceof Error ? error.message : String(error)}`,
    };
  }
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
          if (audioScriptHash(level, script) !== hash) {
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

  // ---- Rubrics: content/rubrics/<level>.json ----
  const rubrics = new Map<Level, Rubric>();
  const rubricsDir = join(contentDir, 'rubrics');
  const rubricNames = existsSync(rubricsDir)
    ? readdirSync(rubricsDir)
        .filter((name) => name.endsWith('.json'))
        .sort()
    : [];
  for (const name of rubricNames) {
    const label = `rubrics/${name}`;
    const json = readJson(join(rubricsDir, name));
    if ('error' in json) {
      errors.push(`${label}: ${json.error}`);
      continue;
    }
    const parsed = rubricSchema.safeParse(json.data);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`${label}: ${issue.path.join('.') || '(root)'} — ${issue.message}`);
      }
      continue;
    }
    const rubric = parsed.data;
    if (name !== `${rubric.level.toLowerCase()}.json`) {
      errors.push(
        `${label}: level — file name must be '${rubric.level.toLowerCase()}.json' for level ${rubric.level}`,
      );
      continue;
    }
    rubrics.set(rubric.level, rubric);
    const spec = specs.get(rubric.level);
    if (!spec) continue;
    for (const slot of spec.activities.writing.tasks) {
      const { own, mediation } = gradedCriteria(spec, slot);
      for (const id of [...own, ...mediation]) {
        if (!rubric.written[id]) {
          errors.push(`${label}: written — missing '${id}', graded in writing slot '${slot.id}'`);
        }
      }
    }
  }

  // ---- Writing tasks: content/<level>/writing/<id>.json ----
  for (const level of LEVELS) {
    const spec = specs.get(level);
    const writingDir = join(contentDir, level.toLowerCase(), 'writing');
    if (!existsSync(writingDir)) continue;
    const names = readdirSync(writingDir)
      .filter((name) => name.endsWith('.json'))
      .sort();
    if (names.length > 0 && !rubrics.has(level)) {
      errors.push(
        `${level.toLowerCase()}/writing: rubric — there is writing content for ${level} but no valid content/rubrics/${level.toLowerCase()}.json`,
      );
    }
    for (const name of names) {
      taskFiles += 1;
      const label = `${level.toLowerCase()}/writing/${name}`;
      const fail = (message: string) => errors.push(`${label}: ${message}`);
      const json = readJson(join(writingDir, name));
      if ('error' in json) {
        fail(json.error);
        continue;
      }
      const parsed = writingTaskSchema.safeParse(json.data);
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
      if (!spec) continue;
      for (const message of checkWritingAgainstExamSpec(task, spec)) fail(message);
      const levelCheck = checkCefrLevel(writingLevelText(task), level, {
        properNouns: task.properNouns,
        allowedWords: task.allowedWords,
      });
      if (!levelCheck.ok) fail(`level — text too hard for ${level}: ${levelCheck.details}`);
    }
  }

  // ---- Oral tasks: content/<level>/speaking/<id>.json and content/<level>/mediation/<id>.json ----
  for (const level of LEVELS) {
    const spec = specs.get(level);
    // Oral types with content in this level → the spec slots that need their rubric.
    const oralSlots = new Map<OralTaskType, string>();
    for (const activity of ['speaking', 'mediation'] as const) {
      const activityDir = join(contentDir, level.toLowerCase(), activity);
      if (!existsSync(activityDir)) continue;
      const names = readdirSync(activityDir)
        .filter((name) => name.endsWith('.json'))
        .sort();
      if (names.length > 0 && !rubrics.has(level)) {
        errors.push(
          `${level.toLowerCase()}/${activity}: rubric — there is oral content for ${level} but no valid content/rubrics/${level.toLowerCase()}.json`,
        );
      }
      for (const name of names) {
        taskFiles += 1;
        const label = `${level.toLowerCase()}/${activity}/${name}`;
        const fail = (message: string) => errors.push(`${label}: ${message}`);
        const json = readJson(join(activityDir, name));
        if ('error' in json) {
          fail(json.error);
          continue;
        }
        const parsed = speakingTaskSchema.safeParse(json.data);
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
        oralSlots.set(task.type, task.slot);
        if (!spec) continue;
        for (const message of checkSpeakingAgainstExamSpec(task, spec)) fail(message);
        const levelCheck = checkCefrLevel(speakingLevelText(task), level, {
          properNouns: task.properNouns,
          allowedWords: task.allowedWords,
        });
        if (!levelCheck.ok) fail(`level — text too hard for ${level}: ${levelCheck.details}`);
      }
    }
    // The oral rubric is only required for the oral types that have content.
    const rubric = rubrics.get(level);
    if (!rubric || !spec) continue;
    const label = `rubrics/${level.toLowerCase()}.json`;
    for (const [type, slotId] of oralSlots) {
      const criteria = rubric.oral?.[type];
      if (!criteria) {
        errors.push(`${label}: oral — missing '${type}', needed by the oral content of ${level}`);
        continue;
      }
      const slot = [...spec.activities.speaking.tasks, ...spec.activities.mediation.tasks].find(
        (t) => t.id === slotId,
      );
      for (const id of slot?.rubric?.criteria ?? []) {
        if (!criteria[id]) {
          errors.push(`${label}: oral.${type} — missing '${id}', graded in oral slot '${slotId}'`);
        }
      }
    }
  }

  // ---- Connectors: content/connectors/<level>.json ----
  const connectorsDir = join(contentDir, 'connectors');
  const connectorNames = existsSync(connectorsDir)
    ? readdirSync(connectorsDir)
        .filter((name) => name.endsWith('.json'))
        .sort()
    : [];
  let connectors = 0;
  for (const name of connectorNames) {
    const label = `connectors/${name}`;
    const json = readJson(join(connectorsDir, name));
    if ('error' in json) {
      errors.push(`${label}: ${json.error}`);
      continue;
    }
    const parsed = connectorsSchema.safeParse(json.data);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`${label}: ${issue.path.join('.') || '(root)'} — ${issue.message}`);
      }
      continue;
    }
    if (name !== `${parsed.data.level.toLowerCase()}.json`) {
      errors.push(
        `${label}: level — file name must be '${parsed.data.level.toLowerCase()}.json' for level ${parsed.data.level}`,
      );
      continue;
    }
    connectors += 1;
  }

  // ---- Vocabulary decks: content/<level>/vocabulary/<id>.json ----
  // Word ids are unique across all decks of all levels (they are keys in IndexedDB).
  const wordFiles = new Map<string, string>();
  const b1Words = new Set<string>(); // `<word>|<partOfSpeech>` of every B1 deck word
  const b2Words: { label: string; index: number; key: string; word: string }[] = [];
  let decks = 0;
  for (const level of LEVELS) {
    const deckDir = join(contentDir, level.toLowerCase(), 'vocabulary');
    if (!existsSync(deckDir)) continue;
    const names = readdirSync(deckDir)
      .filter((name) => name.endsWith('.json'))
      .sort();
    for (const name of names) {
      decks += 1;
      const label = `${level.toLowerCase()}/vocabulary/${name}`;
      const fail = (message: string) => errors.push(`${label}: ${message}`);
      const json = readJson(join(deckDir, name));
      if ('error' in json) {
        fail(json.error);
        continue;
      }
      const parsed = vocabularyDeckSchema.safeParse(json.data);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          fail(`${issue.path.join('.') || '(root)'} — ${issue.message}`);
        }
        continue;
      }
      const deck = parsed.data;
      if (name !== `${deck.id}.json`) fail(`id — '${deck.id}' must match the file name`);
      if (deck.level !== level) {
        fail(`level — '${deck.level}' does not match the folder '${level.toLowerCase()}'`);
      }
      const allowed = new Set((deck.allowedWords ?? []).map((w) => w.toLowerCase()));
      let b2Count = 0;
      deck.words.forEach((word, index) => {
        const key = `${word.word.toLowerCase()}|${word.partOfSpeech}`;
        if (level === 'B1') b1Words.add(key);
        else b2Words.push({ label, index, key, word: word.word });
        // One pass over the tokens feeds both rules. A phrase weighs as its highest-ranked token;
        // allowedWords count as B2 and are never above level.
        const lowerWord = word.word.toLowerCase();
        const phraseAllowed = allowed.has(lowerWord);
        const aboveLevel: string[] = [];
        let rank = phraseAllowed ? LEVEL_RANK.B2 : 0;
        if (!phraseAllowed) {
          for (const token of lowerWord.match(/\p{L}+(?:'\p{L}+)*/gu) ?? []) {
            const tokenRank = allowed.has(token) ? LEVEL_RANK.B2 : wordRank(token);
            rank = Math.max(rank, tokenRank);
            if (!allowed.has(token) && tokenRank > LEVEL_RANK[deck.level]) aboveLevel.push(token);
          }
        }
        if (rank === LEVEL_RANK.B2) b2Count += 1;
        const first = wordFiles.get(word.id);
        if (first) {
          fail(`words.${index}.id — duplicate word id '${word.id}' (also in ${first})`);
        } else wordFiles.set(word.id, label);
        for (const token of aboveLevel) {
          fail(
            `words.${index}.word — '${token}' is above ${deck.level} (CEFR-J); fix the word or add it to the deck's allowedWords`,
          );
        }
      });
      if (deck.level === 'B2' && deck.words.length > 0) {
        const share = Math.round((b2Count / deck.words.length) * 100);
        if (b2Count / deck.words.length < 0.6) {
          fail(
            `words — only ${share}% of the words are B2 (CEFR-J); at least 60% are required (${b2Count} of ${deck.words.length})`,
          );
        }
      }
    }
  }
  for (const w of b2Words) {
    if (b1Words.has(w.key)) {
      errors.push(
        `${w.label}: words.${w.index}.word — '${w.word}' (same part of speech) is already in a B1 deck`,
      );
    }
  }

  return {
    errors,
    examSpecs: files.length,
    taskFiles,
    rubrics: rubrics.size,
    connectors,
    decks,
  };
}
