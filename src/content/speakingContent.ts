import { z } from 'zod';
import { LEVELS } from '../domain/types';
import type { Level } from '../domain/types';
import type { ExamSpec } from './examSpec';
import { infographicSchema } from './writingContent';
import type { Infographic } from './writingContent';

interface SpeakingTaskBase {
  id: string;
  level: Level;
  topic: string;
  title: string;
  instructions: string; // consigna en estilo oficial
  source: { origin: 'original'; author: string; reviewedBy?: string };
  allowedWords?: string[]; // palabras que la tarea necesita y la lista CEFR-J no tiene
  properNouns?: string[]; // nombres propios (no cuentan como vocabulario difícil)
}

/** Monólogo (`speaking-1`): el candidato habla solo y responde a tres preguntas. */
export interface OralMonologueContent extends SpeakingTaskBase {
  activity: 'speaking';
  slot: 'speaking-1';
  type: 'oral-monologue';
  questions: [string, string, string];
}

/** Diálogo (`speaking-2`): el candidato A negocia con el B (Claude) hasta cumplir los objetivos. */
export interface OralDialogueContent extends SpeakingTaskBase {
  activity: 'speaking';
  slot: 'speaking-2';
  type: 'oral-dialogue';
  situation: string;
  roles: {
    candidateA: string; // lo que hace el candidato (se le muestra)
    candidateB: string; // lo que hace Claude: postura y qué negocia (no se muestra al candidato)
  };
  goals: string[]; // 1–3: lo que la pareja debe acordar o decidir
}

/** Mediación oral (`mediation-oral`): mensaje de voz que transmite datos de una infografía. */
export interface OralMediationContent extends SpeakingTaskBase {
  activity: 'mediation';
  slot: 'mediation-oral';
  type: 'oral-mediation';
  recipient: string; // a quién va el mensaje de voz
  situation: string;
  infographic: Infographic;
  mediationFocus: string; // pauta breve para el candidato
  mediationKey?: string; // solo para el examinador (Claude): selección esperada
}

export type SpeakingTaskContent = OralMonologueContent | OralDialogueContent | OralMediationContent;

const nonBlank = z.string().refine((s) => s.trim().length > 0, 'must not be blank');

const base = {
  id: z.string().min(1),
  level: z.enum(LEVELS),
  topic: nonBlank,
  title: nonBlank,
  instructions: nonBlank,
  source: z.strictObject({
    origin: z.literal('original'),
    author: z.string().min(1),
    reviewedBy: z.string().min(1).optional(),
  }),
  allowedWords: z.array(z.string().min(1)).optional(),
  properNouns: z.array(z.string().min(1)).optional(),
};

const monologueSchema = z.strictObject({
  ...base,
  activity: z.literal('speaking'),
  slot: z.literal('speaking-1'),
  type: z.literal('oral-monologue'),
  questions: z.tuple([nonBlank, nonBlank, nonBlank]),
});

const dialogueSchema = z.strictObject({
  ...base,
  activity: z.literal('speaking'),
  slot: z.literal('speaking-2'),
  type: z.literal('oral-dialogue'),
  situation: nonBlank,
  roles: z.strictObject({ candidateA: nonBlank, candidateB: nonBlank }),
  goals: z.array(nonBlank).min(1).max(3),
});

const mediationSchema = z.strictObject({
  ...base,
  activity: z.literal('mediation'),
  slot: z.literal('mediation-oral'),
  type: z.literal('oral-mediation'),
  recipient: nonBlank,
  situation: nonBlank,
  infographic: infographicSchema,
  mediationFocus: nonBlank,
  mediationKey: nonBlank.optional(),
});

export const speakingTaskSchema: z.ZodType<SpeakingTaskContent> = z
  .discriminatedUnion('type', [monologueSchema, dialogueSchema, mediationSchema])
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
export function checkSpeakingAgainstExamSpec(task: SpeakingTaskContent, spec: ExamSpec): string[] {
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
  return errors;
}
