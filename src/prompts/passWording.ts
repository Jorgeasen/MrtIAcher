import { ANCHOR_KEYS } from '../content/rubric';
import type { RubricCriterion } from '../content/rubric';
import type { Infographic } from '../content/writingContent';
import { ANCHOR_BANDS, BANDS } from '../domain/grading';
import type { CriterionId } from '../domain/grading';
import { formatMarksBlock } from './marksBlock';

// Frases comunes a los paquetes y pases para Claude (writing y speaking). Son documentos para Claude:
// en inglés aquí, no en i18n. Cambiar una frase cambia el paquete de writing (hay un snapshot).

/** Nombres en inglés de los criterios (el id va al lado y en el bloque de notas). */
export const CRITERION_NAMES: Record<CriterionId, string> = {
  'task-fulfilment': 'Task fulfilment',
  organisation: 'Organisation',
  range: 'Range and variety',
  accuracy: 'Accuracy',
  interaction: 'Interaction',
  'phonological-control': 'Phonological control',
  'mediation-task': 'Mediation: task fulfilment',
  'mediation-strategies': 'Mediation strategies',
};

export const BAND_PLACEHOLDER = '<band>';

export function list(values: readonly (string | number)[], last = 'and'): string {
  if (values.length <= 1) return values.join('');
  return `${values.slice(0, -1).join(', ')} ${last} ${values[values.length - 1]}`;
}

/** La escala de bandas y la regla de 9/7/5/2,5 entre las anclas oficiales. `subject`: lo evaluado. */
export function bandScaleLines(subject = 'a text'): string[] {
  const between = (band: number, upper: number, lower: number) =>
    `${band} (between ${upper} and ${lower})`;
  return [
    `Band scale for every criterion: ${BANDS.join(', ')}. Use only these ten values.`,
    `Descriptors are given for the anchor bands ${list(ANCHOR_BANDS)}. When ${subject} falls between two anchors, use the band between them: ${list(
      [between(9, 10, 8), between(7, 8, 6.5), between(5, 6.5, 4), between(2.5, 4, 1)],
    )}.`,
  ];
}

/** Un criterio con sus descriptores por banda ancla, precedido de una línea en blanco. */
export function criterionLines(id: CriterionId, criterion: RubricCriterion): string[] {
  const lines = ['', `${CRITERION_NAMES[id]} (${id})`];
  for (const key of ANCHOR_KEYS) lines.push(`  ${key}: ${criterion.anchors[key]}`);
  return lines;
}

/** Bloque de notas de ejemplo (con `<band>`) dentro de una valla de código. */
export function exampleMarksBlock(taskId: string, criteria: readonly CriterionId[]): string {
  return (
    '```\n' +
    formatMarksBlock(taskId, Object.fromEntries(criteria.map((id) => [id, BAND_PLACEHOLDER]))) +
    '\n```'
  );
}

/** Cómo escribir los bloques de notas al final de la respuesta. `perTask`: 'the task' o 'each task'. */
export function marksFormatSentence(perTask: string): string {
  return `Then, at the very end of your answer, write one marks block for ${perTask}, exactly in this format, each block inside its own \`\`\` code block so that its line breaks survive copying: one key per line, the task id as given, each criterion id followed by one band from the scale (replace ${BAND_PLACEHOLDER}), and nothing after the last END-MARKS except the closing \`\`\`.`;
}

/** Infografía en texto: título, fuente y hechos por apartado. */
export function infographicLines({ title, source, sections }: Infographic): string[] {
  const lines = [`Infographic (text version): "${title}" (source: ${source})`];
  for (const section of sections) {
    lines.push(`- ${section.heading}`);
    for (const fact of section.facts) lines.push(`  - ${fact}`);
  }
  return lines;
}
