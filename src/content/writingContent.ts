import { z } from 'zod';
import { LEVELS } from '../domain/types';
import type { Level, WritingTaskType } from '../domain/types';
import type { ExamSpec } from './examSpec';

export type WritingType = WritingTaskType;

/** Infografía de una tarea de mediación (escrita u oral): el candidato selecciona y transmite datos. */
export interface Infographic {
  title: string;
  source: string;
  sections: { heading: string; facts: string[] }[];
}

interface WritingTaskBase {
  id: string;
  level: Level;
  activity: 'writing';
  slot: string;
  topic: string;
  title: string;
  instructions: string; // consigna en estilo oficial
  points: [string, string, string]; // las tres pautas
  source: { origin: 'original'; author: string; reviewedBy?: string };
  allowedWords?: string[]; // palabras que la tarea necesita y la lista CEFR-J no tiene
  properNouns?: string[]; // nombres propios (no cuentan como vocabulario difícil)
  // Sin wordsMin/wordsMax: el intervalo de palabras sale del hueco de exam-specs.
}

export interface WritingProductionContent extends WritingTaskBase {
  type: 'written-production';
}

export interface WritingCoproductionContent extends WritingTaskBase {
  type: 'written-coproduction-mediation';
  input: { kind: 'email' | 'chat'; from: string; subject?: string; body: string }; // mensaje al que se responde
  infographic: Infographic;
  mediationFocus: string; // pauta breve para el candidato: qué tipo de información y para quién
  mediationKey?: string; // solo para el corrector (va en el paquete, nunca en pantalla): selección esperada
}

export type WritingTaskContent = WritingProductionContent | WritingCoproductionContent;

const nonBlank = z.string().refine((s) => s.trim().length > 0, 'must not be blank');

export const infographicSchema: z.ZodType<Infographic> = z.strictObject({
  title: nonBlank,
  source: nonBlank,
  sections: z.array(z.strictObject({ heading: nonBlank, facts: z.array(nonBlank).min(1) })).min(1),
});

const base = {
  id: z.string().min(1),
  level: z.enum(LEVELS),
  activity: z.literal('writing'),
  slot: z.string().min(1),
  topic: nonBlank,
  title: nonBlank,
  instructions: nonBlank,
  points: z.tuple([nonBlank, nonBlank, nonBlank]),
  source: z.strictObject({
    origin: z.literal('original'),
    author: z.string().min(1),
    reviewedBy: z.string().min(1).optional(),
  }),
  allowedWords: z.array(z.string().min(1)).optional(),
  properNouns: z.array(z.string().min(1)).optional(),
};

const productionSchema = z.strictObject({ ...base, type: z.literal('written-production') });

const coproductionSchema = z.strictObject({
  ...base,
  type: z.literal('written-coproduction-mediation'),
  input: z.strictObject({
    kind: z.enum(['email', 'chat']),
    from: nonBlank,
    subject: nonBlank.optional(),
    body: nonBlank,
  }),
  infographic: infographicSchema,
  mediationFocus: nonBlank,
  mediationKey: nonBlank.optional(),
});

export const writingTaskSchema: z.ZodType<WritingTaskContent> = z
  .discriminatedUnion('type', [productionSchema, coproductionSchema])
  .superRefine((task, ctx) => {
    // Ids are unique across the whole repo: <level>-<activity>-<type>-NNNN.
    const idPrefix = `${task.level.toLowerCase()}-${task.activity}-${task.type}`;
    if (!new RegExp(`^${idPrefix}-\\d{4}$`).test(task.id)) {
      ctx.addIssue({
        code: 'custom',
        path: ['id'],
        message: `id must look like '${idPrefix}-NNNN'`,
      });
    }
  });

/** Comprobaciones que necesitan la configuración del examen. Devuelve "ruta — mensaje"; vacío si todo está bien. */
export function checkWritingAgainstExamSpec(task: WritingTaskContent, spec: ExamSpec): string[] {
  const errors: string[] = [];
  if (task.level !== spec.level) {
    errors.push(`level — task level ${task.level} does not match exam spec level ${spec.level}`);
  }
  const slot = spec.activities.writing.tasks.find((t) => t.id === task.slot);
  if (!slot) {
    errors.push(`slot — '${task.slot}' is not a task of writing in the ${spec.level} exam spec`);
    return errors;
  }
  if (slot.type !== task.type) {
    errors.push(`type — slot '${task.slot}' expects '${slot.type}' but the task is '${task.type}'`);
  }
  return errors;
}
