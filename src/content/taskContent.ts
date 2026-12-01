import { z } from 'zod';
import { LEVELS } from '../domain/types';
import { normalizeAnswer } from '../domain/taskScoring';
import type { Level, ObjectiveActivity } from '../domain/types';
import type { ExamSpec } from './examSpec';

export {
  OBJECTIVE_TASK_TYPES,
  type ObjectiveTaskType,
  type ObjectiveActivity,
} from '../domain/types';

export interface ScriptTurn {
  speaker: string;
  voice: string;
  text: string;
}

export type Stimulus =
  | { kind: 'text'; title?: string; paragraphs: { id?: string; text: string }[] } // reading; gapped-text usa marcadores {{gap:ID}}
  | {
      kind: 'audio';
      script: ScriptTurn[];
      audio: string;
      durationSeconds: number;
      scriptHash: string;
    };

interface TaskContentBase {
  id: string;
  level: Level;
  activity: ObjectiveActivity;
  slot: string;
  topic: string;
  title: string;
  instructions: string;
  source: { origin: 'original'; author: string; reviewedBy?: string };
  allowedWords?: string[]; // palabras que la tarea necesita y la lista CEFR-J no tiene (no cuentan como difíciles)
  properNouns?: string[]; // nombres propios del texto o guion (no cuentan como vocabulario difícil)
  stimulus?: Stimulus; // obligatorio salvo en reading matching cuyos ítems son los párrafos
}

export interface Option {
  id: string;
  text: string;
}

export interface MatchingContent extends TaskContentBase {
  type: 'matching';
  reusableOptions: boolean;
  options: Option[];
  items: { id: string; prompt: string; answer: string; explanation: string }[];
}

export interface GappedTextContent extends TaskContentBase {
  type: 'gapped-text';
  candidates: Option[];
  items: { id: string; answer: string; explanation: string }[]; // item.id = id del hueco en el texto
}

export interface MultipleChoiceContent extends TaskContentBase {
  type: 'multiple-choice';
  items: { id: string; prompt: string; options: Option[]; answer: string; explanation: string }[];
}

export interface SentenceCompletionContent extends TaskContentBase {
  type: 'sentence-completion';
  items: { id: string; prompt: string; answers: string[]; explanation: string }[]; // prompt contiene "___"
}

export type TaskContent =
  MatchingContent | GappedTextContent | MultipleChoiceContent | SentenceCompletionContent;

const GAP_MARKER = /\{\{gap:([^}]*)\}\}/g;
export const BLANK = '___';

const nonBlank = z.string().refine((s) => s.trim().length > 0, 'must not be blank');
const optionSchema = z.strictObject({ id: z.string().min(1), text: nonBlank });

const stimulusSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('text'),
    title: nonBlank.optional(),
    paragraphs: z
      .array(z.strictObject({ id: z.string().min(1).optional(), text: nonBlank }))
      .min(1),
  }),
  z.strictObject({
    kind: z.literal('audio'),
    script: z
      .array(
        z.strictObject({ speaker: z.string().min(1), voice: z.string().min(1), text: nonBlank }),
      )
      .min(1),
    audio: z.string().regex(/\.opus$/, 'must be an .opus file path'),
    durationSeconds: z.number().positive(),
    scriptHash: z.string().regex(/^[0-9a-f]{64}$/, 'must be a SHA-256 hex digest'),
  }),
]);

const base = {
  id: z.string().min(1),
  level: z.enum(LEVELS),
  activity: z.enum(['reading', 'listening']),
  slot: z.string().min(1),
  topic: z.string().min(1),
  title: z.string().min(1),
  instructions: z.string().min(1),
  source: z.strictObject({
    origin: z.literal('original'),
    author: z.string().min(1),
    reviewedBy: z.string().min(1).optional(),
  }),
  properNouns: z.array(z.string().min(1)).optional(),
  allowedWords: z.array(z.string().min(1)).optional(),
  stimulus: stimulusSchema.optional(),
};

const matchingSchema = z.strictObject({
  ...base,
  type: z.literal('matching'),
  reusableOptions: z.boolean(),
  options: z.array(optionSchema).min(2),
  items: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        prompt: nonBlank,
        answer: z.string().min(1),
        explanation: nonBlank,
      }),
    )
    .min(1),
});

const gappedTextSchema = z.strictObject({
  ...base,
  type: z.literal('gapped-text'),
  candidates: z.array(optionSchema).min(2),
  items: z
    .array(
      z.strictObject({ id: z.string().min(1), answer: z.string().min(1), explanation: nonBlank }),
    )
    .min(1),
});

const multipleChoiceSchema = z.strictObject({
  ...base,
  type: z.literal('multiple-choice'),
  items: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        prompt: nonBlank,
        options: z.array(optionSchema).length(3),
        answer: z.string().min(1),
        explanation: nonBlank,
      }),
    )
    .min(1),
});

const sentenceCompletionSchema = z.strictObject({
  ...base,
  type: z.literal('sentence-completion'),
  items: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        prompt: nonBlank,
        answers: z.array(nonBlank).min(1),
        explanation: nonBlank,
      }),
    )
    .min(1),
});

function duplicates(values: string[]): string[] {
  return values.filter((v, i) => values.indexOf(v) !== i);
}

export const taskContentSchema: z.ZodType<TaskContent> = z
  .discriminatedUnion('type', [
    matchingSchema,
    gappedTextSchema,
    multipleChoiceSchema,
    sentenceCompletionSchema,
  ])
  .superRefine((task, ctx) => {
    const fail = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });

    // Ids are unique across the whole repo: <level>-<activity>-<type>-NNNN.
    const idPrefix = `${task.level.toLowerCase()}-${task.activity}-${task.type}`;
    if (!new RegExp(`^${idPrefix}-\\d{4}$`).test(task.id)) {
      fail(['id'], `id must look like '${idPrefix}-NNNN'`);
    }
    for (const id of duplicates(task.items.map((i) => i.id))) {
      fail(['items'], `duplicate item id '${id}'`);
    }

    // stimulus
    const { stimulus } = task;
    if (task.activity === 'listening') {
      if (stimulus?.kind !== 'audio') fail(['stimulus'], 'listening tasks need an audio stimulus');
    } else if (stimulus?.kind === 'audio') {
      fail(['stimulus'], 'reading tasks cannot have an audio stimulus');
    } else if (stimulus === undefined && task.type !== 'matching') {
      fail(['stimulus'], `reading ${task.type} tasks need a text stimulus`);
    }

    switch (task.type) {
      case 'matching': {
        const optionIds = task.options.map((o) => o.id);
        for (const id of duplicates(optionIds)) fail(['options'], `duplicate option id '${id}'`);
        task.items.forEach((item, i) => {
          if (!optionIds.includes(item.answer)) {
            fail(['items', i, 'answer'], `answer '${item.answer}' is not an option id`);
          }
        });
        if (!task.reusableOptions) {
          for (const id of duplicates(task.items.map((i) => i.answer))) {
            fail(
              ['items'],
              `reusableOptions is false but option '${id}' is the key of several items`,
            );
          }
        }
        break;
      }
      case 'gapped-text': {
        const candidateIds = task.candidates.map((c) => c.id);
        for (const id of duplicates(candidateIds))
          fail(['candidates'], `duplicate candidate id '${id}'`);
        task.items.forEach((item, i) => {
          if (!candidateIds.includes(item.answer)) {
            fail(['items', i, 'answer'], `answer '${item.answer}' is not a candidate id`);
          }
        });
        for (const id of duplicates(task.items.map((i) => i.answer))) {
          fail(['items'], `candidate '${id}' is the key of several gaps`);
        }
        const text =
          stimulus?.kind === 'text' ? stimulus.paragraphs.map((p) => p.text).join('\n') : '';
        const gaps = [...text.matchAll(GAP_MARKER)].map((m) => m[1]!);
        for (const id of duplicates(gaps))
          fail(['stimulus'], `gap '${id}' appears more than once in the text`);
        const itemIds = task.items.map((i) => i.id);
        for (const id of gaps) {
          if (!itemIds.includes(id)) fail(['stimulus'], `gap '${id}' in the text has no item`);
        }
        task.items.forEach((item, i) => {
          if (!gaps.includes(item.id)) {
            fail(
              ['items', i, 'id'],
              `item '${item.id}' has no {{gap:${item.id}}} marker in the text`,
            );
          }
        });
        break;
      }
      case 'multiple-choice': {
        task.items.forEach((item, i) => {
          const optionIds = item.options.map((o) => o.id);
          for (const id of duplicates(optionIds)) {
            fail(['items', i, 'options'], `duplicate option id '${id}'`);
          }
          if (!optionIds.includes(item.answer)) {
            fail(['items', i, 'answer'], `answer '${item.answer}' is not an option id`);
          }
        });
        break;
      }
      case 'sentence-completion': {
        task.items.forEach((item, i) => {
          if (item.prompt.split(BLANK).length !== 2) {
            fail(['items', i, 'prompt'], `prompt must contain exactly one blank (${BLANK})`);
          }
        });
        break;
      }
    }
  });

/** Comprobaciones que necesitan la configuración del examen. Devuelve los mensajes "ruta — mensaje"; vacío si todo está bien. */
export function checkAgainstExamSpec(task: TaskContent, spec: ExamSpec): string[] {
  const errors: string[] = [];
  if (task.level !== spec.level) {
    errors.push(`level — task level ${task.level} does not match exam spec level ${spec.level}`);
  }
  const slot = spec.activities[task.activity].tasks.find((t) => t.id === task.slot);
  if (!slot) {
    errors.push(
      `slot — '${task.slot}' is not a task of ${task.activity} in the ${spec.level} exam spec`,
    );
    return errors;
  }
  if (slot.type !== task.type) {
    errors.push(`type — slot '${task.slot}' expects '${slot.type}' but the task is '${task.type}'`);
  }
  if (slot.items !== undefined && slot.items !== task.items.length) {
    errors.push(
      `items — slot '${task.slot}' expects ${slot.items} items but the task has ${task.items.length}`,
    );
  }
  const pool =
    task.type === 'matching'
      ? task.options
      : task.type === 'gapped-text'
        ? task.candidates
        : undefined;
  if (pool && !(task.type === 'matching' && task.reusableOptions)) {
    const distractors = pool.length - task.items.length;
    const expected = slot.distractors ?? 0;
    if (distractors !== expected) {
      errors.push(
        `distractors — slot '${task.slot}' expects ${expected} but the task has ${distractors}`,
      );
    }
  }
  if (task.type === 'matching' && task.reusableOptions && slot.options !== undefined) {
    if (task.options.length !== slot.options) {
      errors.push(
        `options — slot '${task.slot}' expects ${slot.options} options but the task has ${task.options.length}`,
      );
    }
  }
  if (task.type === 'multiple-choice' && slot.options !== undefined) {
    task.items.forEach((item, i) => {
      if (item.options.length !== slot.options) {
        errors.push(
          `items.${i}.options — slot '${task.slot}' expects ${slot.options} options per item`,
        );
      }
    });
  }
  if (task.type === 'sentence-completion') {
    const max = slot.maxWordsPerAnswer;
    task.items.forEach((item, i) => {
      item.answers.forEach((answer, j) => {
        const words = normalizeAnswer(answer).split(' ').filter(Boolean).length;
        const path = `items.${i}.answers.${j}`;
        if (words === 0) {
          errors.push(`${path} — '${answer}' is empty once normalised`);
        } else if (max !== undefined && words > max) {
          errors.push(`${path} — '${answer}' has ${words} words, the slot allows ${max}`);
        }
      });
    });
  }
  return errors;
}
